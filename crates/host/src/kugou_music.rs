//! KuGou Music (kugou.com): its own web player, in a WebView of its own, hidden under the cabin page.
//!
//! Its answers are read **here**, in the host, not in the page: KuGou's own API sends no CORS header and
//! takes no JSONP callback (`songsearch`, `mobilecdn`, `krcs` — measured 2026-12-10), so a script in the
//! page can't ask it anything. The browser's same-origin rule doesn't apply to this process, and the calls
//! need no signature (only a user agent and a referer), so the search, the charts and the words are read
//! with `ureq` and handed to the cabin page as they are.
//!
//! Playing is the page's own: KuGou's play address is signed (md5 over its parameters, and its newer endpoint
//! takes an `encode_album_audio_id`), so no player of this app's can ask for a song's file — the page plays,
//! and `kugou_music.js` drives it and reads what it does.
//!
//! Signing in is KuGou's own page, in a window on the PC's desktop (`signin.rs`), on this WebView's profile.

use std::cell::{Cell, RefCell};
use std::path::Path;
use std::sync::mpsc::{Receiver, Sender, channel};

use base64::Engine as _;

use crate::signin::{self, Progress, SignInWindow};
use crate::speakers::{self, Equalizer, Head, Speaker};
use crate::webview::{self, OffscreenWebView, Stage};

/// KuGou Music's web player.
pub const HOME: &str = "https://www.kugou.com/";

/// What its WebView shows while the app is closed: a page of nothing, which costs nothing.
const PUT_AWAY: &str = "about:blank";

/// What its API is asked with: its own pages' agent, and their referer (it answers neither to no one).
const AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) \
                     Chrome/131.0 Safari/537.36";

/// What the cabin page asks of KuGou Music (`kugouMusic` in ui/src/shared/host.ts).
#[derive(Debug, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(tag = "action", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Command {
    /// Run (hidden): the KuGou Music app is open.
    Start,
    /// KuGou's sign-in, in a window on the desktop.
    SignIn,
    /// Forget the sign-in, and start again signed out.
    SignOut,
    /// A question, answered with the same `id`.
    Ask {
        id: u32,
        question: Question,
    },
    /// Play a list of songs (as the app has them) from the one at `at`, in the page's own player.
    Play {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        songs: Option<Vec<Track>>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        at: Option<u32>,
    },
    Pause,
    Next,
    Previous,
    Seek {
        seconds: f64,
    },
    /// The page player's volume, 0 to 100.
    Volume {
        percent: f64,
    },
    Shuffle {
        on: bool,
    },
    Repeat {
        mode: Repeat,
    },
    /// The app closed: its page put away.
    Stop,
}

impl Command {
    /// For KuGou's page (all but the host's own: running, signing in and out, asking and being put away).
    fn for_page(&self) -> bool {
        !matches!(self, Command::Start | Command::SignIn | Command::SignOut | Command::Ask { .. } | Command::Stop)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Repeat {
    Off,
    All,
    One,
}

/// What the app may ask of KuGou Music, read by the host (`kugou_music.rs`).
#[derive(Clone, Debug, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(tag = "ask", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Question {
    /// What its search finds: songs (`page` from 1).
    Search {
        query: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        page: Option<u32>,
    },
    /// A chart's page (`id` as the home's cards have it): its songs.
    Chart {
        id: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        page: Option<u32>,
    },
    /// Home: KuGou's charts.
    Home,
    /// A song's words, by its `hash`.
    Lyrics { hash: String },
    /// The signed-in account's "I like" songs.
    Favorites,
    /// Add or remove a song from the signed-in account's "I like" list.
    Favorite { track: Track, saved: bool },
    /// The signed-in account's songs for today (KuGou's daily recommendations).
    Daily,
}

/// A song of a list, as the cab shows it.
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Track {
    /// KuGou's file hash: what its page is told to play.
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub cover: Option<String>,
    pub duration: f64,
    /// A song its account may not play without a subscription (the cab says so).
    pub vip: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub album_id: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mix_song_id: Option<u64>,
}

/// A playlist, album, singer or chart, in a list.
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Item {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub image: Option<String>,
    /// `chart` (a page of charts' own): which page it opens.
    pub kind: String,
}

/// A row of a page: its title, and what it holds.
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Shelf {
    pub title: String,
    pub items: Vec<Item>,
    /// A row of songs (a chart's, played straight from it).
    pub tracks: Vec<Track>,
}

/// A page of KuGou's own (home): rows of it.
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Sections {
    pub shelves: Vec<Shelf>,
}

/// A search's results.
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Results {
    pub songs: Vec<Track>,
    /// More songs than it sent: the next page's worth.
    pub more: bool,
}

/// A chart's page: what it is, and its songs.
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Collection {
    pub item: Item,
    pub tracks: Vec<Track>,
    /// More songs than it sent: the next page's worth.
    pub more: bool,
}

/// A line of a song's words, at its second.
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Line {
    pub at: f64,
    pub text: String,
}

/// KuGou Music's answer to one question (`id` as asked): the one field its question asked for.
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Answer {
    #[serde(rename(serialize = "id"))]
    pub answer: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub search: Option<Results>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub chart: Option<Collection>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub home: Option<Sections>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lyrics: Option<Vec<Line>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub favorites: Option<Vec<Track>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub favorite: Option<Vec<Track>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub daily: Option<Vec<Track>>,
    /// Why it couldn't answer: the app says so.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub said: Option<String>,
}

/// What KuGou Music plays, and where in it (its page's own player).
#[derive(Clone, Debug, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Playback {
    pub track: Option<Track>,
    pub playing: bool,
    /// The song played to its end (`playing` false with this: nothing more to play unless the page moves on).
    #[serde(default)]
    pub ended: bool,
    /// The whole list played out, it doesn't repeat: nothing more to play until another song starts.
    #[serde(default)]
    pub done: bool,
    pub loading: bool,
    pub position: f64,
    pub duration: f64,
    pub volume: Option<f64>,
    pub shuffle: bool,
    pub repeat: Option<Repeat>,
    pub queue: u32,
    pub index: i32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub said: Option<String>,
}

/// Whether it's signed in, and playing.
#[derive(Clone, Copy, Debug, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct State {
    pub signed_in: bool,
    pub playing: bool,
}

/// What its page says, as it comes (a message from `kugou_music.js`).
#[derive(Debug, serde::Deserialize)]
#[serde(tag = "type", rename_all = "camelCase", rename_all_fields = "camelCase")]
enum Message {
    Ready,
    Playback { playback: Option<Playback> },
    State { signed_in: bool, playing: bool },
}

/// What the page said, for the host's own loop to take.
pub enum Report {
    /// Its page loaded anew (the app opened, or a song's page after it).
    Ready,
    Playback(Option<Box<Playback>>),
    State(State),
    /// The music's spectrum, while the cab's Equalizer asks for it ([`speakers::read_spectrum`]).
    Spectrum(Vec<u8>),
    /// Its sign-in window closed, signed in (`true`) or not.
    SignInWindow(bool),
}

/// KuGou Music: its page, and the answers read for it.
pub struct KuGouMusic {
    view: OffscreenWebView,
    sign_in: RefCell<Option<SignInWindow>>,
    /// Put away (its app closed): its next `Start` loads its page again.
    idle: Cell<bool>,
    /// What the page was told of the cab, sent again when it loads anew.
    told: RefCell<Told>,
    /// Questions being read (a thread each: a request is a wait, and the host's own loop is the game's).
    asking: Sender<Answer>,
    answered: Receiver<Answer>,
}

/// What the host tells KuGou Music's page of the cab (never the cabin page's to send): the truck's speakers
/// (`None`: as it is, a truck whose speakers aren't known), the driver's head, and the camera outside (its
/// distance, metres; 0: not known). As the other players' (qq_music.rs).
#[derive(Debug, PartialEq, serde::Serialize)]
#[serde(tag = "action", rename_all = "camelCase")]
enum Cab {
    Speakers {
        speakers: Option<Vec<Speaker>>,
    },
    Head {
        #[serde(flatten)]
        head: Head,
    },
    Outside {
        on: bool,
        distance: f32,
    },
    /// The player's tone (the cab's Settings › Sound): bass, mid and treble, dB each.
    Equalizer {
        #[serde(flatten)]
        equalizer: Equalizer,
    },
    /// The music's spectrum wanted (the cab's Equalizer open) or not: the page says it as it plays.
    Spectrum {
        on: bool,
    },
}

/// What the page was told last of the cab (sent again to a page that loaded anew).
#[derive(Debug, Default)]
struct Told {
    speakers: Option<Option<Vec<Speaker>>>,
    head: Option<Head>,
    camera: Option<(bool, f32)>,
    equalizer: Option<Equalizer>,
    spectrum: Option<bool>,
    messages: [Option<String>; 5],
}

impl KuGouMusic {
    /// Its WebView (performance.rs counts its processes).
    pub fn view(&self) -> &OffscreenWebView {
        &self.view
    }

    /// Opens KuGou Music's web player in a WebView of `stage`'s frame, hidden under the cabin page.
    pub fn start(stage: &Stage, width: u32, height: u32, user_data: &Path) -> Result<Self, webview::Error> {
        let view = OffscreenWebView::new(stage, width, height, user_data)?;
        view.log_as("kugou music")?;
        view.show(false)?;
        stage.add(&view, false)?;
        // The truck speakers' sound first: the page's script makes its own of it.
        view.add_startup_script(concat!(include_str!("cab_sound.js"), "\n", include_str!("kugou_music.js")))?;
        view.navigate(HOME)?;
        let (asking, answered) = channel();
        Ok(Self {
            view,
            sign_in: RefCell::new(None),
            idle: Cell::new(false),
            told: RefCell::default(),
            asking,
            answered,
        })
    }

    /// The truck's speakers (none: its sound plays as it is), the driver's head, and whether the camera is outside
    /// the cab and how far (metres; 0: not known): the page is told the speakers as they change, the head as it moves,
    /// the camera as it goes in or out or a quarter metre further, the tone as it's set and the spectrum as it's
    /// wanted (as YouTube's: youtube.rs). What was told is kept, to be told again to a page that loads anew.
    pub fn cab(
        &self,
        speakers: Option<&[Speaker]>,
        head: Head,
        outside: bool,
        distance: f32,
        equalizer: Equalizer,
        spectrum: bool,
    ) -> windows::core::Result<()> {
        let mut told = self.told.borrow_mut();
        // The head first: the speakers' loudness is set from where it is as they're placed.
        if told.head != Some(head) && head.is_sound() {
            told.head = Some(head);
            let message = serde_json::to_string(&Cab::Head { head }).unwrap_or_default();
            told.messages[1] = Some(message.clone());
            self.view.post_json(&message)?;
        }
        if told.speakers.as_ref().map(Option::as_deref) != Some(speakers) {
            let speakers = speakers.map(<[_]>::to_vec);
            told.speakers = Some(speakers.clone());
            let message = serde_json::to_string(&Cab::Speakers { speakers }).unwrap_or_default();
            told.messages[0] = Some(message.clone());
            self.view.post_json(&message)?;
        }
        let camera = (outside, if outside { (distance * 4.0).round() / 4.0 } else { 0.0 });
        if told.camera != Some(camera) && camera.1.is_finite() {
            told.camera = Some(camera);
            let message = serde_json::to_string(&Cab::Outside { on: camera.0, distance: camera.1 }).unwrap_or_default();
            told.messages[2] = Some(message.clone());
            self.view.post_json(&message)?;
        }
        if told.equalizer != Some(equalizer) {
            told.equalizer = Some(equalizer);
            let message = serde_json::to_string(&Cab::Equalizer { equalizer }).unwrap_or_default();
            told.messages[3] = Some(message.clone());
            self.view.post_json(&message)?;
        }
        if told.spectrum != Some(spectrum) {
            told.spectrum = Some(spectrum);
            let message = serde_json::to_string(&Cab::Spectrum { on: spectrum }).unwrap_or_default();
            told.messages[4] = Some(message.clone());
            self.view.post_json(&message)?;
        }
        Ok(())
    }

    pub fn command(&self, command: &Command) -> windows::core::Result<()> {
        match command {
            Command::Start => {
                if self.idle.replace(false) {
                    return self.view.navigate(HOME);
                }
                Ok(())
            }
            Command::SignIn => {
                self.open_sign_in(&signin::KUGOU);
                Ok(())
            }
            Command::SignOut => {
                self.view.delete_cookies()?;
                self.view.navigate(HOME)
            }
            Command::Stop => {
                self.idle.set(true);
                self.view.navigate(PUT_AWAY)
            }
            // Asked of KuGou's own API, here: the page can't (no CORS, no JSONP).
            Command::Ask { id, question } => {
                let session: Result<Option<crate::kugou_cloudlist::Session>, String> =
                    if matches!(question, Question::Favorites | Question::Favorite { .. } | Question::Daily) {
                        self.view
                            .cookies(HOME)
                            .map_err(|_| "酷狗登录状态读取失败，请重新登录后重试。".to_string())
                            .and_then(|cookies| crate::kugou_cloudlist::Session::from_cookies(&cookies).map(Some))
                    } else {
                        Ok(None)
                    };
                self.read(*id, question.clone(), session);
                Ok(())
            }
            _ if command.for_page() => self.view.post_json(&serde_json::to_string(command).unwrap_or_default()),
            _ => Ok(()),
        }
    }

    /// KuGou's sign-in window, opened (or brought forward if it is).
    fn open_sign_in(&self, site: &'static signin::Site) {
        let mut sign_in = self.sign_in.borrow_mut();
        if let Some(window) = sign_in.as_ref() {
            window.bring_forward();
            return;
        }
        match SignInWindow::open(self.view.environment(), site) {
            Ok(window) => *sign_in = Some(window),
            Err(e) => crate::startup::mark(&format!("host: the KuGou Music sign-in window couldn't open: {e}")),
        }
    }

    /// Reads a question in a thread of its own (its answer taken by the host's loop: `take_answers`).
    fn read(&self, id: u32, question: Question, session: Result<Option<crate::kugou_cloudlist::Session>, String>) {
        let asking = self.asking.clone();
        std::thread::spawn(move || {
            let answer = answer(id, &question, session);
            let _ = asking.send(answer);
        });
    }

    /// The answers read since the last call.
    pub fn take_answers(&self) -> Vec<Answer> {
        let mut answers = Vec::new();
        while let Ok(answer) = self.answered.try_recv() {
            answers.push(answer);
        }
        answers
    }

    /// What its page said since the last call (a message of `kugou_music.js`'s), and the answers read.
    pub fn take_reports(&self) -> Vec<Report> {
        let mut reports = Vec::new();
        // Its sign-in window done (signed in, or closed): its cookies are set on this profile, so the page
        // loads again, signed in or not (it says which itself).
        let progress = self.sign_in.borrow().as_ref().map(SignInWindow::progress);
        if let Some(progress @ (Progress::SignedIn | Progress::Closed)) = progress {
            self.sign_in.borrow_mut().take();
            let _ = self.view.navigate(HOME);
            reports.push(Report::SignInWindow(progress == Progress::SignedIn));
        }
        for said in self.view.take_page_messages() {
            if let Some(bars) = speakers::read_spectrum(&said) {
                reports.push(Report::Spectrum(bars));
                continue;
            }
            // What the truck's speakers made of its sound, for the log (and only that, short: as QQ Music's).
            if let Ok(value) = serde_json::from_str::<serde_json::Value>(&said)
                && let Some(words) = value.get("speakers").and_then(serde_json::Value::as_str)
            {
                let known = words == "no media element found" || words.starts_with("through the speakers (");
                if known && words.len() <= 60 {
                    log!("[kugou music] speakers: {words}");
                }
                continue;
            }
            match serde_json::from_str::<Message>(&said) {
                Ok(Message::Ready) => {
                    // A page loaded anew: the cab as it is (speakers, head, camera).
                    for told in self.told.borrow().messages.iter().flatten() {
                        let _ = self.view.post_json(told);
                    }
                    reports.push(Report::Ready)
                }
                Ok(Message::Playback { playback }) => reports.push(Report::Playback(playback.map(Box::new))),
                Ok(Message::State { signed_in, playing }) => reports.push(Report::State(State { signed_in, playing })),
                Err(_) => {}
            }
        }
        reports
    }

    /// Whether the WebView failed since the last call (it's then closed and started again when needed).
    pub fn failed(&self) -> bool {
        self.view.take_failure().is_some()
    }

    /// Takes the WebView off the frame; it closes as it's dropped.
    pub fn close(self, stage: &Stage) {
        let _ = stage.remove(&self.view);
    }
}

/// A question's answer, read from KuGou's own API.
fn answer(id: u32, question: &Question, session: Result<Option<crate::kugou_cloudlist::Session>, String>) -> Answer {
    let mut answer = Answer { answer: id, ..Answer::default() };
    let read = match question {
        Question::Home => read_home().map(|home| answer.home = Some(home)),
        Question::Search { query, page } => {
            read_search(query, page.unwrap_or(1)).map(|found| answer.search = Some(found))
        }
        Question::Chart { id, page } => read_chart(id, page.unwrap_or(1)).map(|chart| answer.chart = Some(chart)),
        Question::Lyrics { hash } => read_lyrics(hash).map(|words| answer.lyrics = Some(words)),
        Question::Favorites => session
            .and_then(|session| session.ok_or_else(|| "请先登录酷狗账号，再使用收藏功能。".to_string()))
            .and_then(|session| crate::kugou_cloudlist::favorites(&session))
            .map(|tracks| answer.favorites = Some(tracks)),
        Question::Favorite { track, saved } => session
            .and_then(|session| session.ok_or_else(|| "请先登录酷狗账号，再使用收藏功能。".to_string()))
            .and_then(|session| crate::kugou_cloudlist::set_favorite(&session, track, *saved))
            .map(|tracks| answer.favorite = Some(tracks)),
        Question::Daily => session
            .and_then(|session| session.ok_or_else(|| "请先登录酷狗账号，再查看每日推荐。".to_string()))
            .and_then(|session| crate::kugou_cloudlist::daily(&session))
            .map(|tracks| answer.daily = Some(tracks)),
    };
    if let Err(said) = read {
        log!("[kugou music] {said}");
        answer.said = Some(said);
    }
    answer
}

/// A KuGou request's client: Windows' own TLS (schannel), named explicitly — ureq's default provider is
/// rustls, which this build leaves off (its `native-tls` feature is the one enabled) — trusting the system's
/// root certificates (ureq's default, webpki's, schannel can't verify with).
pub(crate) fn client() -> ureq::Agent {
    ureq::Agent::config_builder()
        .tls_config(
            ureq::tls::TlsConfig::builder()
                .provider(ureq::tls::TlsProvider::NativeTls)
                .root_certs(ureq::tls::RootCerts::PlatformVerifier)
                .build(),
        )
        .build()
        .into()
}

/// A request of KuGou's own API: its pages' agent and referer, and its answer as JSON.
fn get(url: &str) -> Result<serde_json::Value, String> {
    let mut response = client()
        .get(url)
        .header("User-Agent", AGENT)
        .header("Referer", HOME)
        .call()
        .map_err(|error| format!("kugou: {error}"))?;
    let said = response.body_mut().read_to_string().map_err(|error| format!("kugou: {error}"))?;
    serde_json::from_str(&said).map_err(|_| "kugou: its answer wasn't JSON".to_string())
}

/// Home: KuGou's charts, as cards.
fn read_home() -> Result<Sections, String> {
    let said = get("http://mobilecdn.kugou.com/api/v3/rank/list?version=9108&parentid=0&area_code=1")?;
    let charts = said["data"]["info"].as_array().cloned().unwrap_or_default();
    let items: Vec<Item> = charts
        .iter()
        .filter_map(|chart| {
            let id = match chart["rankid"].as_i64() {
                Some(id) => id.to_string(),
                None => return None,
            };
            let title = chart["rankname"].as_str()?.to_string();
            Some(Item {
                id,
                title,
                subtitle: String::new(),
                image: chart["imgurl"].as_str().map(ToOwned::to_owned),
                kind: "chart".to_string(),
            })
        })
        .collect();
    if items.is_empty() {
        return Err("kugou: its charts came empty".to_string());
    }
    Ok(Sections { shelves: vec![Shelf { title: "排行榜".to_string(), items, tracks: Vec::new() }] })
}

/// A search: songs (KuGou's song search, 30 at a page).
fn read_search(query: &str, page: u32) -> Result<Results, String> {
    let url = format!(
        "https://songsearch.kugou.com/song_search_v2?keyword={}&page={}&pagesize=30&platform=WebFilter\
         &userid=-1&clientver=2000&iscorrection=1&privilege_filter=0&filter=10",
        encoded(query),
        page.max(1),
    );
    let said = get(&url)?;
    let lists = said["data"]["lists"].as_array().cloned().unwrap_or_default();
    let songs: Vec<Track> = lists.iter().filter_map(track_of_search).collect();
    let total = said["data"]["total"].as_f64().unwrap_or(0.0);
    Ok(Results { more: (page as f64) * 30.0 < total, songs })
}

/// A chart's page: its songs (100 at a page, its own order).
fn read_chart(id: &str, page: u32) -> Result<Collection, String> {
    let url = format!(
        "http://mobilecdn.kugou.com/api/v3/rank/song?rankid={}&page={}&pagesize=100&version=9108",
        encoded(id),
        page.max(1),
    );
    let said = get(&url)?;
    let songs = said["data"]["info"].as_array().cloned().unwrap_or_default();
    let tracks: Vec<Track> = songs.iter().filter_map(track_of_chart).collect();
    if tracks.is_empty() {
        return Err("kugou: this chart came empty".to_string());
    }
    let total = said["data"]["total"].as_f64().unwrap_or(0.0);
    Ok(Collection {
        item: Item {
            id: id.to_string(),
            title: String::new(),
            subtitle: String::new(),
            image: None,
            kind: "chart".to_string(),
        },
        tracks,
        more: (page as f64) * 100.0 < total,
    })
}

/// A song's words: KuGou's own (a lyric id and its key, then the words themselves, base64).
fn read_lyrics(hash: &str) -> Result<Vec<Line>, String> {
    let found = get(&format!("https://krcs.kugou.com/search?ver=1&man=yes&client=mobi&hash={}", encoded(hash)))?;
    let candidate = found["candidates"]
        .as_array()
        .and_then(|list| list.first())
        .ok_or_else(|| "kugou: no words for this song".to_string())?;
    let id = candidate["id"].as_str().unwrap_or_default();
    let key = candidate["accesskey"].as_str().unwrap_or_default();
    if id.is_empty() || key.is_empty() {
        return Err("kugou: no words for this song".to_string());
    }
    let said = get(&format!(
        "https://lyrics.kugou.com/download?ver=1&client=pc&id={}&accesskey={}&fmt=lrc&charset=utf8",
        encoded(id),
        encoded(key),
    ))?;
    let content = said["content"].as_str().unwrap_or_default();
    let words = base64::engine::general_purpose::STANDARD
        .decode(content)
        .map_err(|_| "kugou: its words weren't base64".to_string())?;
    let text = String::from_utf8_lossy(&words);
    Ok(parse_lrc(&text))
}

/// A song of a search's list.
fn track_of_search(song: &serde_json::Value) -> Option<Track> {
    let id = song["FileHash"].as_str()?.to_string();
    Some(Track {
        id,
        title: song["SongName"].as_str().unwrap_or_default().to_string(),
        artist: song["SingerName"].as_str().unwrap_or_default().to_string(),
        album: song["AlbumName"].as_str().unwrap_or_default().to_string(),
        cover: song["Image"].as_str().map(|url| url.replace("{size}", "400")),
        duration: song["Duration"].as_f64().unwrap_or(0.0),
        vip: paid(song["Privilege"].as_i64(), song["PayType"].as_i64()),
        album_id: number_as_u64(&song["AlbumID"]),
        mix_song_id: number_as_u64(&song["MixSongID"]),
    })
}

/// A song of a chart's list (its own names: `filename` is `singer - song`).
fn track_of_chart(song: &serde_json::Value) -> Option<Track> {
    let id = song["hash"].as_str()?.to_string();
    let name = song["filename"].as_str().unwrap_or_default();
    let title = song["songname"].as_str().unwrap_or(name).to_string();
    let artist = match song["authors"].as_array() {
        Some(authors) => {
            authors.iter().filter_map(|author| author["author_name"].as_str()).collect::<Vec<_>>().join(", ")
        }
        None => name.split_once(" - ").map(|(singer, _)| singer.to_string()).unwrap_or_default(),
    };
    Some(Track {
        id,
        title,
        artist,
        album: song["album_name"].as_str().unwrap_or_default().to_string(),
        cover: song["album_sizable_cover"]
            .as_str()
            .or_else(|| song["imgurl"].as_str())
            .map(|url| url.replace("{size}", "400")),
        duration: song["duration"].as_f64().unwrap_or(0.0),
        vip: paid(song["privilege"].as_i64(), song["pay_type"].as_i64()),
        album_id: number_as_u64(&song["album_id"]),
        mix_song_id: number_as_u64(&song["mixsongid"]),
    })
}

fn number_as_u64(value: &serde_json::Value) -> Option<u64> {
    value.as_u64().or_else(|| value.as_str()?.parse().ok())
}

/// Whether a song needs a subscription: its privilege above 0, and a price to pay for it.
pub(crate) fn paid(privilege: Option<i64>, pay_type: Option<i64>) -> bool {
    privilege.unwrap_or(0) > 0 && pay_type.unwrap_or(0) > 0
}

/// A song's words as lines with their times (LRC), as the cab draws them.
fn parse_lrc(text: &str) -> Vec<Line> {
    let mut lines = Vec::new();
    for said in text.lines() {
        let mut rest = said.trim_start();
        let mut times = Vec::new();
        while let Some(after) = rest.strip_prefix('[') {
            let Some((stamp, tail)) = after.split_once(']') else { break };
            match stamp.split_once(':') {
                Some((minute, second)) => match (minute.parse::<f64>(), second.parse::<f64>()) {
                    (Ok(minute), Ok(second)) => {
                        times.push(minute * 60.0 + second);
                        rest = tail;
                    }
                    // `[ti:…]`, `[ar:…]`: its own notes of the song, not a line of it.
                    _ => break,
                },
                None => break,
            }
        }
        let words = rest.trim();
        if words.is_empty() {
            continue;
        }
        for at in times {
            lines.push(Line { at, text: words.to_string() });
        }
    }
    lines.sort_by(|a, b| a.at.total_cmp(&b.at));
    lines
}

/// A query's text, as a URL carries it.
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

/// Its state, as the cabin page takes it.
pub fn state_message(state: Option<&State>) -> String {
    serde_json::json!({
        "type": "kugouMusic",
        "signedIn": state.map(|state| state.signed_in),
        "playing": state.map(|state| state.playing),
    })
    .to_string()
}

/// What it plays, as the cabin page takes it.
pub fn playback_message(playback: Option<&Playback>) -> String {
    serde_json::to_string(&serde_json::json!({ "type": "kugouMusicPlayback", "playback": playback }))
        .unwrap_or_default()
}

/// Its answer, as the cabin page takes it.
pub fn answer_message(answer: &Answer) -> String {
    let mut message = serde_json::to_value(answer).unwrap_or_default();
    message["type"] = "kugouMusicAnswer".into();
    message.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_its_page_says() {
        // The state's fields are camelCase, as the page posts them (`signedIn`, not `signed_in`).
        let Some(Message::State { signed_in, playing }) =
            serde_json::from_str(r#"{"type":"state","signedIn":true,"playing":false}"#).ok()
        else {
            panic!("a state");
        };
        assert!(signed_in);
        assert!(!playing);
        assert!(matches!(serde_json::from_str(r#"{"type":"ready"}"#), Ok(Message::Ready)));
        let Some(Message::Playback { playback }) = serde_json::from_str(r#"{"type":"playback","playback":null}"#).ok()
        else {
            panic!("a playback");
        };
        assert!(playback.is_none());
        // Speakers' messages are the truck's, not the page's.
        assert!(serde_json::from_str::<Message>(r#"{"type":"speakers","speakers":[]}"#).is_err());
    }

    #[test]
    fn speaks_https_through_windows_tls() {
        // ureq's default provider is rustls, which this build leaves out: an https request panicked
        // instead of failing ("uri scheme is https, provider is Rustls but feature is not enabled").
        let tls = client().config().tls_config().clone();
        assert_eq!(tls.provider(), ureq::tls::TlsProvider::NativeTls);
        // And the system's roots, not the webpki ones ureq defaults to (schannel found none of those).
        assert!(matches!(tls.root_certs(), ureq::tls::RootCerts::PlatformVerifier));
    }

    #[test]
    fn reads_the_words_of_a_song() {
        let words = parse_lrc("[ti:晴天]\n[ar:周杰伦]\n[00:12.34]故事的小黄花\n[00:18.00]从出生那年就飘着\n");
        assert_eq!(words.len(), 2, "its own notes aren't lines");
        assert!((words[0].at - 12.34).abs() < 0.001);
        assert_eq!(words[0].text, "故事的小黄花");
        assert!((words[1].at - 18.0).abs() < 0.001);
        // Several times on one line: the same words, at each.
        let twice = parse_lrc("[00:05.00][00:10.00]再来一次\n");
        assert_eq!(twice.len(), 2);
        assert_eq!(twice[0].text, "再来一次");
        assert_eq!(twice[1].text, "再来一次");
    }

    #[test]
    fn answers_the_cabin_as_it_takes_them() {
        let answer = Answer {
            answer: 7,
            home: Some(Sections {
                shelves: vec![Shelf {
                    title: "排行榜".into(),
                    items: vec![Item {
                        id: "8888".into(),
                        title: "TOP500".into(),
                        kind: "chart".into(),
                        ..Item::default()
                    }],
                    tracks: Vec::new(),
                }],
            }),
            ..Answer::default()
        };
        let said: serde_json::Value = serde_json::from_str(&answer_message(&answer)).unwrap();
        assert_eq!(said["type"], "kugouMusicAnswer");
        assert_eq!(said["id"], serde_json::json!(7));
        assert_eq!(said["home"]["shelves"][0]["items"][0]["id"], serde_json::json!("8888"));
        // A chart's answer keeps its own field (a chart's page is a playlist's shape).
        assert!(said.get("chart").is_none());
    }

    #[test]
    fn asks_its_api_for_what_the_app_wants() {
        // The question's own tag and fields, as `shared/host.ts` writes them.
        let asked = serde_json::to_value(Question::Chart { id: "8888".into(), page: Some(2) }).unwrap();
        assert_eq!(asked["ask"], serde_json::json!("chart"));
        assert_eq!(asked["id"], serde_json::json!("8888"));
        assert_eq!(asked["page"], serde_json::json!(2));
        let search = serde_json::to_value(Question::Search { query: "晴天".into(), page: None }).unwrap();
        assert_eq!(search["ask"], serde_json::json!("search"));
        assert!(search.get("page").is_none());
        assert_eq!(serde_json::to_value(Question::Favorites).unwrap()["ask"], "favorites");
    }

    #[test]
    fn reads_a_query_as_a_url_carries_it() {
        assert_eq!(encoded("晴天"), "%E6%99%B4%E5%A4%A9");
        assert_eq!(encoded("a b"), "a+b");
        assert_eq!(encoded("x-1_2.3~"), "x-1_2.3~");
    }
}
