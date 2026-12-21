//! Internet radio (Radio Browser, radio-browser.info): stations by country, and search by name or frequency.
//!
//! Radio Browser sends no CORS header, so its catalogue is read **here**, in the host, and handed to the cabin
//! page. The sound itself is the page's own `<audio>`: every station is a public stream address, with no
//! sign-in and no signed URL, so the cabin can play it straight.
//!
//! While a station plays, a small thread in the host measures the way to it: a TCP connect to the stream's
//! host and port every two seconds, timed (latency) and counted (loss: connects that failed, of the last
//! twenty), passed to the page as `radioNetwork`.

use std::collections::VecDeque;
use std::net::{SocketAddr, TcpStream, ToSocketAddrs};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::Sender;
use std::thread;
use std::time::{Duration, Instant};

/// Radio Browser's public mirrors, tried in turn (one being down or slow doesn't leave the app without a list).
const MIRRORS: [&str; 5] = [
    "https://de1.api.radio-browser.info",
    "https://nl1.api.radio-browser.info",
    "https://fi1.api.radio-browser.info",
    "https://at1.api.radio-browser.info",
    "https://all.api.radio-browser.info",
];

/// What Radio Browser's operators ask a client to call itself.
const AGENT: &str = "WestPlayPlus/2.4.2 (https://github.com/WestPlay)";

/// How many stations a country or a search returns at most.
const LIMIT: u32 = 100;

/// How often the stream is probed, and how many probes the loss is reckoned over.
const PROBE_EVERY: Duration = Duration::from_secs(2);
const PROBE_WINDOW: usize = 20;
const PROBE_TIMEOUT: Duration = Duration::from_millis(2000);

/// What the cabin page asks of the radio (`radio` in ui/src/shared/host.ts).
#[derive(Debug, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(tag = "action", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Command {
    /// A question, answered with `radioAnswer` and the same `id`.
    Ask { id: u32, question: Question },
    /// Watch the network to this stream address, for `radioNetwork`.
    Probe { url: String },
    /// Stop watching (nothing of it is playing any more).
    ProbeStop,
}

/// What the app may ask of the radio (`radio.rs`).
#[derive(Clone, Debug, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(tag = "ask", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Question {
    /// Every country / region with stations, the most stations first.
    Regions,
    /// The stations of a country / region (`code`: its ISO 3166-1 code, `CN`).
    Stations { code: String },
    /// Stations whose name or genre (tag) has `query`; a number (`97.4`, `FM 97.4`) finds the frequency.
    Search { query: String },
}

/// A country or region, and how many stations it has.
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Region {
    /// ISO 3166-1 alpha-2 (`CN`, `GB`).
    pub code: String,
    /// Its name as Radio Browser has it (in English; the page says it in the cab's language).
    pub name: String,
    pub stations: u32,
}

/// A station, as the cab shows and plays it.
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Station {
    pub id: String,
    pub name: String,
    /// The stream's address (`url_resolved` where Radio Browser has it).
    pub url: String,
    pub favicon: Option<String>,
    pub country: String,
    pub country_code: String,
    pub tags: Vec<String>,
    pub codec: String,
    pub bitrate: u32,
    pub language: String,
    pub votes: u32,
}

/// The answer to one question.
#[derive(Clone, Debug, Default, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Answer {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub regions: Option<Vec<Region>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stations: Option<Vec<Station>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub search: Option<Vec<Station>>,
    /// Why it couldn't answer (said by the app).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub said: Option<String>,
}

/// The way to the stream as the last probe found it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Network {
    /// The last successful connect's time in milliseconds (`None`: none has succeeded yet).
    pub latency_ms: Option<u32>,
    /// Percent of the last probes' connects that failed, 0 to 100.
    pub loss: f64,
    /// How many probes are in that reckoning (at most `PROBE_WINDOW`).
    pub samples: u32,
}

impl Network {
    fn record(&mut self, latency: Option<u32>, successes: &mut VecDeque<bool>) {
        successes.push_back(latency.is_some());
        while successes.len() > PROBE_WINDOW {
            successes.pop_front();
        }
        if latency.is_some() {
            self.latency_ms = latency;
        }
        let total = successes.len().max(1) as f64;
        let lost = successes.iter().filter(|ok| !**ok).count() as f64;
        self.loss = ((lost / total) * 1000.0).round() / 10.0;
        self.samples = successes.len() as u32;
    }
}

/// A probe of the stream running in a thread of its own.
pub struct Probe {
    stop: Arc<AtomicBool>,
}

impl Probe {
    /// Starts watching `url`, sending `radioNetwork` messages on `out` every `PROBE_EVERY`.
    pub fn start(url: String, out: Sender<String>) -> Self {
        let stop = Arc::new(AtomicBool::new(false));
        let stopping = Arc::clone(&stop);
        thread::spawn(move || {
            let endpoint = endpoint(&url);
            let mut network = Network { latency_ms: None, loss: 0.0, samples: 0 };
            let mut successes = VecDeque::new();
            // The first sample at once, then every `PROBE_EVERY` until stopped.
            let mut next = Instant::now();
            while !stopping.load(Ordering::Relaxed) {
                let latency = endpoint.as_ref().and_then(|(host, port)| probe_once(host, *port));
                network.record(latency, &mut successes);
                if out.send(network_message(&network)).is_err() {
                    break;
                }
                next += PROBE_EVERY;
                let now = Instant::now();
                if next > now {
                    // Sleep in short slices, so stopping is quick.
                    let mut left = next - now;
                    while !left.is_zero() && !stopping.load(Ordering::Relaxed) {
                        let slice = left.min(Duration::from_millis(100));
                        thread::sleep(slice);
                        left = left.saturating_sub(slice);
                    }
                } else {
                    next = now;
                }
            }
        });
        Self { stop }
    }

    /// Stops watching. The thread ends within a moment (it checks every 100 ms while it waits); not joined, so
    /// opening another station isn't held up by a connect still timing out.
    pub fn stop(self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

impl Drop for Probe {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

/// Answers `question` with Radio Browser's catalogue (blocking; called in a thread of its own).
pub fn answer(question: &Question) -> Answer {
    let read = match question {
        Question::Regions => read_regions().map(|regions| Answer { regions: Some(regions), ..Answer::default() }),
        Question::Stations { code } => {
            read_stations(&format!("countrycode={}&hidebroken=true&order=votes&reverse=true&limit={LIMIT}", encoded(&code.to_uppercase())))
                .map(|stations| Answer { stations: Some(stations), ..Answer::default() })
        }
        Question::Search { query } => read_search(query).map(|stations| Answer { search: Some(stations), ..Answer::default() }),
    };
    match read {
        Ok(answer) => answer,
        Err(said) => {
            log!("[radio] {said}");
            Answer { said: Some(said), ..Answer::default() }
        }
    }
}

/// Every country / region with stations, the most stations first.
fn read_regions() -> Result<Vec<Region>, String> {
    let said = get("/json/countries")?;
    let mut regions = parse_regions(&said);
    if regions.is_empty() {
        return Err("radio: its countries came empty".to_string());
    }
    regions.sort_by(|a, b| b.stations.cmp(&a.stations).then_with(|| a.name.cmp(&b.name)));
    Ok(regions)
}

fn parse_regions(said: &serde_json::Value) -> Vec<Region> {
    said.as_array()
        .map(|rows| {
            rows.iter()
                .filter_map(|row| {
                    let code = row["iso_3166_1"].as_str()?.trim().to_uppercase();
                    if code.len() != 2 {
                        return None;
                    }
                    let stations = row["stationcount"].as_u64().unwrap_or(0);
                    if stations == 0 {
                        return None;
                    }
                    let name = row["name"].as_str().unwrap_or(&code).trim().to_string();
                    Some(Region { code, name, stations: stations.min(u32::MAX as u64) as u32 })
                })
                .collect()
        })
        .unwrap_or_default()
}

/// A country's stations, or a search's: `query` is the search endpoint's parameters.
fn read_stations(query: &str) -> Result<Vec<Station>, String> {
    let said = get(&format!("/json/stations/search?{query}"))?;
    Ok(parse_stations(&said))
}

/// Search by name (or frequency) and by tag (genre); both found, the name's first, each station once.
fn read_search(query: &str) -> Result<Vec<Station>, String> {
    let wanted = query.trim();
    if wanted.is_empty() {
        return Ok(Vec::new());
    }
    let mut stations: Vec<Station> = Vec::new();
    let mut seen = std::collections::HashSet::new();
    let mut add = |found: Vec<Station>| {
        for station in found {
            if seen.insert(station.id.clone()) {
                stations.push(station);
            }
        }
    };
    let mut last_error = None;
    for term in terms(wanted) {
        let filter = format!("name={}&hidebroken=true&order=votes&reverse=true&limit={LIMIT}", encoded(&term));
        match read_stations(&filter) {
            Ok(found) => add(found),
            Err(error) => last_error = Some(error),
        }
    }
    let tag = format!("tag={}&hidebroken=true&order=votes&reverse=true&limit={LIMIT}", encoded(wanted));
    match read_stations(&tag) {
        Ok(found) => add(found),
        Err(error) => last_error = Some(error),
    }
    if stations.is_empty()
        && let Some(error) = last_error
    {
        return Err(error);
    }
    stations.truncate(LIMIT as usize * 2);
    Ok(stations)
}

/// What to search names for: the query as typed, and with `FM`/`AM` taken out (a frequency is often written
/// without it in station names: `FM 97.4` → `97.4`), each once.
fn terms(query: &str) -> Vec<String> {
    let mut found = vec![query.to_string()];
    let stripped: String = query
        .split_whitespace()
        .filter_map(|word| {
            let lower = word.to_lowercase();
            if lower == "fm" || lower == "am" {
                return None;
            }
            if let Some(prefix) = lower.strip_suffix("fm").or_else(|| lower.strip_suffix("am"))
                && !prefix.is_empty()
                && prefix.chars().all(|c| c.is_ascii_digit() || c == '.')
            {
                return Some(prefix.to_string());
            }
            Some(word.to_string())
        })
        .collect::<Vec<_>>()
        .join(" ");
    let stripped = stripped.trim().to_string();
    if !stripped.is_empty() && !found.contains(&stripped) {
        found.push(stripped);
    }
    found
}

fn parse_stations(said: &serde_json::Value) -> Vec<Station> {
    said.as_array()
        .map(|rows| rows.iter().filter_map(station_of).collect())
        .unwrap_or_default()
}

fn station_of(row: &serde_json::Value) -> Option<Station> {
    let name = row["name"].as_str().unwrap_or_default().trim().to_string();
    if name.is_empty() {
        return None;
    }
    // The stream's address: the resolved one where there is one (the station's own may be a redirect or a
    // playlist's address the browser can't play as it is).
    let address = ["url_resolved", "url"]
        .iter()
        .filter_map(|key| row[*key].as_str())
        .map(str::trim)
        .find(|url| url.starts_with("http://") || url.starts_with("https://"))?;
    let id = row["stationuuid"].as_str().unwrap_or_default().to_string();
    let id = if id.is_empty() { format!("{name}:{address}") } else { id };
    let favicon = row["favicon"]
        .as_str()
        .map(str::trim)
        .filter(|url| url.starts_with("http://") || url.starts_with("https://"))
        .map(ToOwned::to_owned);
    let tags = row["tags"]
        .as_str()
        .unwrap_or_default()
        .split(',')
        .map(|tag| tag.trim().to_lowercase())
        .filter(|tag| !tag.is_empty())
        .take(8)
        .collect();
    Some(Station {
        id,
        name,
        url: address.to_string(),
        favicon,
        country: row["country"].as_str().unwrap_or_default().trim().to_string(),
        country_code: row["countrycode"].as_str().unwrap_or_default().trim().to_uppercase(),
        tags,
        codec: row["codec"].as_str().unwrap_or_default().trim().to_string(),
        bitrate: row["bitrate"].as_u64().unwrap_or(0).min(u32::MAX as u64) as u32,
        language: row["language"].as_str().unwrap_or_default().trim().to_string(),
        votes: row["votes"].as_u64().unwrap_or(0).min(u32::MAX as u64) as u32,
    })
}

/// A request to Radio Browser, trying each mirror until one answers.
fn get(path: &str) -> Result<serde_json::Value, String> {
    let agent = client();
    let mut last = String::from("radio: no mirror answered");
    for mirror in MIRRORS {
        let url = format!("{mirror}{path}");
        match agent.get(&url).header("User-Agent", AGENT).header("Accept", "application/json").call() {
            Ok(mut response) => match response.body_mut().read_to_string() {
                Ok(said) => match serde_json::from_str(&said) {
                    Ok(value) => return Ok(value),
                    Err(_) => last = format!("radio: {mirror} didn't answer JSON"),
                },
                Err(error) => last = format!("radio: {mirror}: {error}"),
            },
            Err(error) => last = format!("radio: {mirror}: {error}"),
        }
    }
    Err(last)
}

fn client() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(8)))
        .tls_config(
            ureq::tls::TlsConfig::builder()
                .provider(ureq::tls::TlsProvider::NativeTls)
                .root_certs(ureq::tls::RootCerts::PlatformVerifier)
                .build(),
        )
        .build()
        .into()
}

fn encoded(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for byte in text.as_bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(*byte as char),
            b' ' => out.push('+'),
            other => out.push_str(&format!("%{other:02X}")),
        }
    }
    out
}

/// The host and port a stream address connects to (`https` 443, `http` 80 unless given).
fn endpoint(url: &str) -> Option<(String, u16)> {
    let lower = url.trim().to_lowercase();
    let default_port = if lower.starts_with("https://") {
        443
    } else if lower.starts_with("http://") {
        80
    } else {
        return None;
    };
    let rest = url.trim().split_once("://").map(|(_, rest)| rest)?;
    let authority = rest.split(['/', '?', '#']).next()?;
    let authority = authority.rsplit('@').next()?;
    if let Some(stripped) = authority.strip_prefix('[') {
        let (host, after) = stripped.split_once(']')?;
        let port = match after.strip_prefix(':') {
            Some(text) => text.parse().ok()?,
            None => default_port,
        };
        return Some((host.to_string(), port));
    }
    match authority.rsplit_once(':') {
        Some((host, port)) if !host.is_empty() && port.chars().all(|c| c.is_ascii_digit()) => {
            Some((host.to_string(), port.parse().ok()?))
        }
        _ if !authority.is_empty() => Some((authority.to_string(), default_port)),
        _ => None,
    }
}

/// One probe: connect to the stream's host and port, how long it took in ms (`None`: it failed).
fn probe_once(host: &str, port: u16) -> Option<u32> {
    let started = Instant::now();
    let addrs: Vec<SocketAddr> = (host, port).to_socket_addrs().ok()?.collect();
    for addr in addrs {
        if TcpStream::connect_timeout(&addr, PROBE_TIMEOUT).is_ok() {
            return Some(started.elapsed().as_millis().min(u32::MAX as u128) as u32);
        }
    }
    None
}

/// Its answer, as the cabin page takes it.
pub fn answer_message(id: u32, answer: &Answer) -> String {
    let mut message = serde_json::to_value(answer).unwrap_or_default();
    message["type"] = "radioAnswer".into();
    message["id"] = id.into();
    message.to_string()
}

/// The way to the stream now, as the cabin page takes it.
pub fn network_message(network: &Network) -> String {
    serde_json::json!({
        "type": "radioNetwork",
        "latencyMs": network.latency_ms,
        "loss": network.loss,
        "samples": network.samples,
    })
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_countries_with_stations_and_drops_the_empty_ones() {
        let said = serde_json::json!([
            { "name": "Andorra", "iso_3166_1": "AD", "stationcount": 8 },
            { "name": "Atlantis", "iso_3166_1": "AT", "stationcount": 0 },
            { "name": "China", "iso_3166_1": "cn", "stationcount": 421 },
            { "name": "Broken", "stationcount": 50 },
        ]);
        let regions = parse_regions(&said);
        assert_eq!(
            regions,
            vec![
                Region { code: "AD".into(), name: "Andorra".into(), stations: 8 },
                Region { code: "CN".into(), name: "China".into(), stations: 421 },
            ]
        );
    }

    #[test]
    fn reads_a_station_as_the_cab_shows_it() {
        let said = serde_json::json!([
            {
                "stationuuid": "abc",
                "name": "  怀集音乐之声 ",
                "url": "http://old.example/stream",
                "url_resolved": "https://lhttp.qingting.fm/live/4804/64k.mp3",
                "favicon": "http://www.hj0758.cn/favicon.ico",
                "country": "China",
                "countrycode": "cn",
                "tags": "Music, Chinese ,,",
                "codec": "MP3",
                "bitrate": 0,
                "language": "chinese",
                "votes": 10999
            },
            { "name": "No address", "url": "ftp://nope" },
            { "name": "   ", "url": "https://nope" }
        ]);
        let stations = parse_stations(&said);
        assert_eq!(stations.len(), 1);
        let station = &stations[0];
        assert_eq!(station.name, "怀集音乐之声");
        assert_eq!(station.url, "https://lhttp.qingting.fm/live/4804/64k.mp3");
        assert_eq!(station.country_code, "CN");
        assert_eq!(station.tags, vec!["music", "chinese"]);
        assert_eq!(station.favicon.as_deref(), Some("http://www.hj0758.cn/favicon.ico"));
        assert_eq!(station.votes, 10999);
    }

    #[test]
    fn a_frequency_is_also_searched_without_fm_or_am() {
        assert_eq!(terms("97.4"), vec!["97.4"]);
        assert_eq!(terms("FM 97.4"), vec!["FM 97.4", "97.4"]);
        assert_eq!(terms("97.4FM"), vec!["97.4FM", "97.4"]);
        assert_eq!(terms("jazz"), vec!["jazz"]);
    }

    #[test]
    fn finds_the_host_and_port_of_a_stream() {
        assert_eq!(endpoint("https://lhttp.qingting.fm/live/4804/64k.mp3"), Some(("lhttp.qingting.fm".into(), 443)));
        assert_eq!(endpoint("http://stream.example.com:8000/radio"), Some(("stream.example.com".into(), 8000)));
        assert_eq!(endpoint("https://user:pass@example.com/live?x=1"), Some(("example.com".into(), 443)));
        assert_eq!(endpoint("http://[::1]:9000/live"), Some(("::1".into(), 9000)));
        assert_eq!(endpoint("not a url"), None);
    }

    #[test]
    fn loss_is_the_share_of_failed_probes_in_the_window() {
        let mut network = Network { latency_ms: None, loss: 0.0, samples: 0 };
        let mut successes = VecDeque::new();
        network.record(Some(42), &mut successes);
        assert_eq!(network.latency_ms, Some(42));
        assert_eq!(network.loss, 0.0);
        assert_eq!(network.samples, 1);
        network.record(None, &mut successes);
        assert_eq!(network.latency_ms, Some(42));
        assert_eq!(network.loss, 50.0);
        assert_eq!(network.samples, 2);
        // A full window: the oldest sample falls out.
        for _ in 0..PROBE_WINDOW {
            network.record(Some(30), &mut successes);
        }
        assert_eq!(network.samples as usize, PROBE_WINDOW);
        assert!(network.loss < 5.1);
    }

    #[test]
    fn messages_carry_what_the_page_reads() {
        let answer = Answer { regions: Some(vec![]), ..Answer::default() };
        let said: serde_json::Value = serde_json::from_str(&answer_message(7, &answer)).unwrap();
        assert_eq!(said["type"], "radioAnswer");
        assert_eq!(said["id"], 7);
        assert!(said["regions"].is_array());
        assert!(said.get("said").is_none());

        let said: serde_json::Value =
            serde_json::from_str(&network_message(&Network { latency_ms: Some(31), loss: 5.0, samples: 20 })).unwrap();
        assert_eq!(said["type"], "radioNetwork");
        assert_eq!(said["latencyMs"], 31);
        assert_eq!(said["loss"], 5.0);
        assert_eq!(said["samples"], 20);
    }
}
