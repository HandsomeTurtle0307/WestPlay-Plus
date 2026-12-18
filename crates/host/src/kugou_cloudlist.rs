//! KuGou's account cloud playlist: the signed-in account's "I like" songs (a playlist of its own,
//! `is_def` 2), read and changed with the account its web page is signed in with. KuGou's own web pages
//! make those requests with the web signature: the account's `KugooID` and `t` (the token) cookies go in
//! the query beside the device's `mid` and `dfid`, and the query and the JSON body are signed
//! (`MD5(salt + sorted key=value + body + salt)`); the gateway routes them to the cloud playlist service
//! (`x-router`). Only the cookies the page already has are read: nothing of the account goes anywhere else.

use std::collections::BTreeMap;

use md5::Digest;
use serde_json::{Value, json};

use crate::kugou_music::{Track, client, paid};

/// The web's app id and client version (`getBaseInfo`): a kugou.com sign-in's token and user id are the
/// web's (the app's gateway rejects them).
const APP_ID: &str = "1014";
const CLIENT_VER: &str = "1000";
/// The web signer's own app id, always sent.
const SRC_APP_ID: &str = "2919";
/// The web signature's salt.
const WEB_SALT: &str = "NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt";
const HOME: &str = "https://www.kugou.com/";
const AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
/// Cloud playlist calls go to the gateway, routed by this header to the cloud playlist service.
const ROUTER: &str = "cloudlist.service.kugou.com";
/// Daily recommendations go to the gateway, routed to their own service.
const EVERYDAY_ROUTER: &str = "everydayrec.service.kugou.com";
/// How many songs one page of a playlist holds at most.
const PAGE: usize = 300;

#[derive(Clone)]
pub struct Session {
    userid: String,
    token: String,
    mid: String,
    dfid: String,
}

impl Session {
    /// The account and device a KuGou Music page's cookies hold: `KugooID` (the user id), `t` (the token),
    /// `mid` and `dfid` (the device). A page that keeps the id and token only in the `KuGoo` cookie
    /// (`KugooID=123&NickName=...&t=...&...`) is read from it.
    pub fn from_cookies(cookies: &[crate::webview::Cookie]) -> Result<Self, String> {
        let ku_goo = cookie(cookies, &["KuGoo"]);
        let pick = |names: &[&str], key: &str| {
            cookie(cookies, names)
                .map(ToOwned::to_owned)
                .or_else(|| ku_goo.and_then(|value| composite_value(value, key)))
        };
        let userid = pick(&["KugooID", "userid"], "KugooID")
            .filter(|value| value.parse::<u64>().is_ok())
            .ok_or_else(|| "请先登录酷狗账号，再使用收藏功能。".to_string())?;
        let token = pick(&["t", "token", "KugooToken"], "t")
            .ok_or_else(|| "酷狗登录凭证不可用，请重新登录酷狗账号。".to_string())?;
        let mid = cookie(cookies, &["mid", "kg_mid", "KUGOU_API_MID"]).unwrap_or_default().to_string();
        let dfid = cookie(cookies, &["dfid", "kg_dfid"]).unwrap_or("-").to_string();
        Ok(Self { userid, token, mid, dfid })
    }
}

struct CloudTrack {
    track: Track,
    file_id: Option<String>,
    /// The song's place in the list (KuGou's `sort`): the list's own order puts the smaller sort first (the newest
    /// "I like" song is 0, as the app lists them), while the API hands its pages over oldest first.
    sort: Option<f64>,
}

/// The signed-in account's "I like" songs, in the list's own order (the newest first, as the app lists them).
pub fn favorites(session: &Session) -> Result<Vec<Track>, String> {
    let list_id = favorite_list_id(session)?;
    read_tracks(session, &list_id).map(|tracks| tracks.into_iter().map(|song| song.track).collect())
}

/// Adds or removes `track` in the account's "I like" list; the whole list as it stands after.
pub fn set_favorite(session: &Session, track: &Track, saved: bool) -> Result<Vec<Track>, String> {
    let list_id = favorite_list_id(session)?;
    let current = read_tracks(session, &list_id)?;
    let existing: Vec<&CloudTrack> = current.iter().filter(|song| song.track.id == track.id).collect();
    let now = unix_time();

    if saved && existing.is_empty() {
        let name = format!("{} - {}", track.artist, track.title).replace(['|', ','], " ");
        let data = json!({
            "userid": session.userid,
            "token": session.token,
            "listid": list_number(&list_id),
            "list_ver": 0,
            "type": 0,
            "slow_upload": 1,
            "scene": "false;null",
            "data": [{
                "number": 1,
                "name": name,
                "hash": track.id,
                "size": 0,
                "sort": 0,
                "timelen": 0,
                "bitrate": 0,
                "album_id": track.album_id.unwrap_or(0),
                "mixsongid": track.mix_song_id.unwrap_or(0),
            }]
        });
        request(
            session,
            ROUTER,
            "/v6/add_song",
            &data,
            &[("last_time", now.to_string()), ("last_area", "gztx".into())],
        )?;
    } else if !saved && !existing.is_empty() {
        let file_ids: Vec<Value> = existing
            .iter()
            .filter_map(|song| song.file_id.as_deref())
            .filter_map(|id| id.parse::<u64>().ok())
            .map(|fileid| json!({ "fileid": fileid }))
            .collect();
        if !file_ids.is_empty() {
            let data = json!({
                "listid": list_number(&list_id),
                "userid": session.userid,
                "data": file_ids,
                "type": 0,
                "token": session.token,
                "list_ver": 0,
            });
            request(
                session,
                ROUTER,
                "/v4/delete_songs",
                &data,
                &[("last_time", now.to_string()), ("last_area", "gztx".into())],
            )?;
        }
    }

    read_tracks(session, &list_id).map(|tracks| tracks.into_iter().map(|song| song.track).collect())
}

/// The signed-in account's songs for today (KuGou's daily recommendations): thirty, chosen for the account,
/// the same all day.
pub fn daily(session: &Session) -> Result<Vec<Track>, String> {
    let data = json!({ "platform": "android", "userid": session.userid });
    let extra = [("platform", "android".to_string())];
    let answer = request(session, EVERYDAY_ROUTER, "/everyday_song_recommend", &data, &extra)?;
    let songs = array_at(&answer, &[&["data", "song_list"], &["data", "info"]])
        .ok_or_else(|| "酷狗没有返回今日推荐，请稍后重试。".to_string())?;
    Ok(songs.iter().filter_map(track_of_cloud).map(|song| song.track).collect())
}

/// The account's "I like" list: its default playlist (`is_def` 2). An answer without that field is
/// looked through by the names KuGou gives it.
fn favorite_list_id(session: &Session) -> Result<String, String> {
    let data = json!({
        "userid": session.userid,
        "token": session.token,
        "total_ver": 979,
        "type": 2,
        "page": 1,
        "pagesize": 100,
    });
    let extra = [("plat", "1".to_string())];
    let answer = request(session, ROUTER, "/v7/get_all_list", &data, &extra)?;
    let lists = array_at(&answer, &[&["data", "info"], &["data", "lists"], &["data", "list"]])
        .ok_or_else(|| "酷狗没有返回账号歌单，请稍后重试。".to_string())?;
    let liked =
        lists.iter().find(|list| number_at(list, &["is_def"]).is_some_and(|kind| kind as i64 == 2)).or_else(|| {
            lists.iter().find(|list| {
                matches!(
                    string_at(list, &["name", "listname", "list_name"]).unwrap_or_default().trim(),
                    "我喜欢" | "我的收藏" | "Liked Songs" | "Favorites"
                )
            })
        });
    liked
        .and_then(|list| string_at(list, &["listid", "list_id", "global_collection_id"]))
        .filter(|id| !id.is_empty())
        .ok_or_else(|| "未找到酷狗账号的“我喜欢”歌单，请先在酷狗中创建该歌单。".to_string())
}

/// Every song of the playlist `list_id`, a page at a time until one comes short (or the list's count is
/// reached).
fn read_tracks(session: &Session, list_id: &str) -> Result<Vec<CloudTrack>, String> {
    let mut tracks = Vec::new();
    let mut seen = 0usize;
    let extra = [("plat", "1".to_string())];
    for page in 1..=100u32 {
        let data = json!({
            "listid": list_id,
            "userid": session.userid,
            "type": 0,
            "page": page,
            "pagesize": PAGE,
            "area_code": 1,
            "allplatform": 1,
            "show_cover": 1,
            "token": session.token,
        });
        let answer = request(session, ROUTER, "/v4/get_list_all_file_v3", &data, &extra)?;
        let songs = array_at(&answer, &[&["data", "info"], &["data", "list"], &["data", "songs"]])
            .ok_or_else(|| "酷狗没有返回收藏歌曲，请稍后重试。".to_string())?;
        seen += songs.len();
        tracks.extend(songs.iter().filter_map(track_of_cloud));
        let total = number_at(&answer["data"], &["count"]).map(|count| count as usize);
        if songs.is_empty() || songs.len() < PAGE || total.is_some_and(|total| seen >= total) {
            in_list_order(&mut tracks);
            return Ok(tracks);
        }
    }
    Err("酷狗收藏歌曲超过当前可读取上限。".to_string())
}

/// The list's own order: the smaller `sort` first (the newest song is 0, as KuGou's app lists them); the API's
/// pages come oldest first. Songs without one keep their place after those that have, in the API's order.
fn in_list_order(tracks: &mut [CloudTrack]) {
    tracks.sort_by(|a, b| match (a.sort, b.sort) {
        (Some(a), Some(b)) => a.partial_cmp(&b).unwrap_or(std::cmp::Ordering::Equal),
        (Some(_), None) => std::cmp::Ordering::Less,
        (None, Some(_)) => std::cmp::Ordering::Greater,
        (None, None) => std::cmp::Ordering::Equal,
    });
}

/// A KuGou request, `router` choosing the service: the JSON `data` body, signed with the account's cookies
/// and the device's ids in the query. `extra` are the request's own query fields (`plat`, `last_time`...).
fn request(
    session: &Session,
    router: &str,
    path: &str,
    data: &Value,
    extra: &[(&str, String)],
) -> Result<Value, String> {
    let now = unix_time_ms();
    let body = serde_json::to_vec(data).map_err(|_| "酷狗请求编码失败。".to_string())?;
    let mut params: BTreeMap<&str, String> = BTreeMap::new();
    params.insert("srcappid", SRC_APP_ID.to_string());
    params.insert("appid", APP_ID.to_string());
    params.insert("clientver", CLIENT_VER.to_string());
    params.insert("clienttime", (now / 1000).to_string());
    params.insert("mid", session.mid.clone());
    params.insert("uuid", now.to_string());
    params.insert("dfid", session.dfid.clone());
    params.insert("userid", session.userid.clone());
    params.insert("token", session.token.clone());
    for (name, value) in extra {
        params.insert(name, value.clone());
    }
    let signature = sign(&params, &body);
    params.insert("signature", signature);
    let query: String = params
        .iter()
        .map(|(name, value)| format!("{}={}", encoded(name), encoded(value)))
        .collect::<Vec<_>>()
        .join("&");
    let url = format!("https://gateway.kugou.com{path}?{query}");
    let mut response = client()
        .post(&url)
        .header("User-Agent", AGENT)
        .header("Content-Type", "application/json")
        .header("Referer", HOME)
        .header("x-router", router)
        .send(&body)
        .map_err(|_| "无法连接酷狗服务，请检查网络后重试。".to_string())?;
    let text = response.body_mut().read_to_string().map_err(|_| "读取酷狗服务响应失败。".to_string())?;
    let answer: Value = serde_json::from_str(&text).map_err(|_| "酷狗服务返回了无效数据。".to_string())?;
    let status = answer["status"].as_i64();
    let code = answer["error_code"].as_i64().unwrap_or(0);
    if status == Some(1) && code == 0 {
        return Ok(answer);
    }
    Err(match code {
        20017 | 20018 => "酷狗登录已失效，请重新登录酷狗账号。".to_string(),
        20006 => "酷狗接口验证失败，请重新登录酷狗账号后再试。".to_string(),
        1002 => "操作过于频繁，请稍后再试。".to_string(),
        20010 => "酷狗返回了无法识别的歌曲信息，请稍后重试。".to_string(),
        other => format!("酷狗收藏请求失败（{other}）。"),
    })
}

/// The web signature: `MD5(salt + sorted "key=value"s + body + salt)`.
fn sign(params: &BTreeMap<&str, String>, body: &[u8]) -> String {
    let mut text = String::from(WEB_SALT);
    for (name, value) in params {
        text.push_str(name);
        text.push('=');
        text.push_str(value);
    }
    text.push_str(&String::from_utf8_lossy(body));
    text.push_str(WEB_SALT);
    md5_hex(text.as_bytes())
}

/// A song of a cloud playlist or of the daily recommendations: `name` is "artist - title.ext", the artists
/// are `singerinfo`, the album `albuminfo` (or `album_name`), the length `timelen` in milliseconds (or
/// `time_length` in seconds, for the daily songs) and the cover `sizable_cover` (a `{size}` in its URL).
fn track_of_cloud(song: &Value) -> Option<CloudTrack> {
    let hash = string_at(song, &["hash", "FileHash", "filehash"])?;
    let raw_name = string_at(song, &["filename", "name", "songname", "song_name"]).unwrap_or_default();
    let shown = strip_audio_extension(&raw_name);
    let fallback = shown.split_once(" - ").map(|(artist, title)| (artist.to_string(), title.to_string()));
    let title = string_at(song, &["songname", "song_name", "SongName"])
        .or_else(|| fallback.as_ref().map(|(_, title)| title.clone()))
        .unwrap_or(shown);
    let artist = singer_names(song)
        .or_else(|| string_at(song, &["author_name", "singer", "artist", "SingerName"]))
        .or_else(|| fallback.map(|(artist, _)| artist))
        .unwrap_or_default();
    let album = song
        .get("albuminfo")
        .and_then(|album| album.get("name"))
        .and_then(Value::as_str)
        .map(ToOwned::to_owned)
        .or_else(|| string_at(song, &["album_name", "albumName", "AlbumName"]))
        .unwrap_or_default();
    let duration = number_at(song, &["timelen"])
        .map(|ms| ms / 1000.0)
        .or_else(|| number_at(song, &["duration", "time_length", "timelength_320"]))
        .unwrap_or_default();
    let privilege =
        number_at(song, &["media_privilege"]).or_else(|| number_at(song, &["privilege"])).map(|value| value as i64);
    let pay_type =
        number_at(song, &["media_pay_type"]).or_else(|| number_at(song, &["pay_type"])).map(|value| value as i64);
    Some(CloudTrack {
        track: Track {
            id: hash,
            title,
            artist,
            album,
            cover: string_at(song, &["imgurl", "cover", "album_sizable_cover", "sizable_cover"])
                .map(|url| url.replace("{size}", "400")),
            duration,
            vip: paid(privilege, pay_type),
            album_id: number_at(song, &["album_id", "AlbumID"]).map(|number| number as u64),
            mix_song_id: number_at(song, &["mixsongid", "mix_song_id", "MixSongID"]).map(|number| number as u64),
        },
        file_id: string_at(song, &["fileid", "file_id"]),
        sort: number_at(song, &["sort"]),
    })
}

/// The artists' names, as `singerinfo` lists them (`[{"name": "..."}]`), joined with commas.
fn singer_names(song: &Value) -> Option<String> {
    let names: Vec<&str> = song
        .get("singerinfo")?
        .as_array()?
        .iter()
        .filter_map(|singer| singer.get("name").and_then(Value::as_str))
        .filter(|name| !name.is_empty())
        .collect();
    (!names.is_empty()).then(|| names.join(", "))
}

/// `name` without a music file's extension ("song.mp3" -> "song").
fn strip_audio_extension(name: &str) -> String {
    const EXTENSIONS: [&str; 7] = [".mp3", ".flac", ".m4a", ".ogg", ".ape", ".wav", ".aac"];
    let lower = name.to_ascii_lowercase();
    EXTENSIONS
        .iter()
        .find_map(|extension| lower.ends_with(extension).then(|| name[..name.len() - extension.len()].to_string()))
        .unwrap_or_else(|| name.to_string())
}

/// A playlist id as the JSON number it is, or the string if it isn't one.
fn list_number(list_id: &str) -> Value {
    list_id.parse::<u64>().map_or_else(|_| json!(list_id), |number| json!(number))
}

fn array_at<'a>(value: &'a Value, paths: &[&[&str]]) -> Option<&'a Vec<Value>> {
    paths.iter().find_map(|path| {
        let mut current = value;
        for key in *path {
            current = current.get(*key)?;
        }
        current.as_array()
    })
}

fn string_at(value: &Value, keys: &[&str]) -> Option<String> {
    keys.iter().find_map(|key| match value.get(*key)? {
        Value::String(value) if !value.is_empty() => Some(value.clone()),
        Value::Number(value) => Some(value.to_string()),
        _ => None,
    })
}

fn number_at(value: &Value, keys: &[&str]) -> Option<f64> {
    keys.iter()
        .find_map(|key| value.get(*key).and_then(|value| value.as_f64().or_else(|| value.as_str()?.parse().ok())))
}

/// A cookie's value by any of `names`, without its quotes.
fn cookie<'a>(cookies: &'a [crate::webview::Cookie], names: &[&str]) -> Option<&'a str> {
    cookies
        .iter()
        .find(|cookie| names.iter().any(|name| cookie.name.eq_ignore_ascii_case(name)))
        .map(|cookie| cookie.value.trim_matches('"'))
        .filter(|value| !value.is_empty())
}

/// A key's value in a `KuGoo` cookie (`KugooID=123&NickName=...&t=...&...`), percent-decoded.
fn composite_value(value: &str, key: &str) -> Option<String> {
    let decoded;
    let text = if value.contains('&') {
        value
    } else {
        decoded = percent_decode(value);
        decoded.as_str()
    };
    text.split('&')
        .filter_map(|pair| pair.split_once('='))
        .find(|(name, _)| name.eq_ignore_ascii_case(key))
        .map(|(_, value)| percent_decode(value))
        .filter(|value| !value.is_empty())
}

fn percent_decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut at = 0;
    while at < bytes.len() {
        if bytes[at] == b'%'
            && at + 2 < bytes.len()
            && let (Some(high), Some(low)) = (hex_digit(bytes[at + 1]), hex_digit(bytes[at + 2]))
        {
            out.push(high << 4 | low);
            at += 3;
        } else {
            out.push(bytes[at]);
            at += 1;
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_digit(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

fn md5_hex(bytes: &[u8]) -> String {
    hex_lower(&md5::Md5::digest(bytes))
}

fn hex_lower(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn encoded(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for byte in text.as_bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(*byte as char),
            other => out.push_str(&format!("%{other:02X}")),
        }
    }
    out
}

fn unix_time() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or_default()
}

fn unix_time_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cookie(name: &str, value: &str) -> crate::webview::Cookie {
        crate::webview::Cookie {
            name: name.into(),
            value: value.into(),
            domain: ".kugou.com".into(),
            path: "/".into(),
            expires: 0.0,
            http_only: true,
            secure: false,
            session: false,
            same_site: 0,
        }
    }

    #[test]
    fn signs_like_the_web_client() {
        let mut params: BTreeMap<&str, String> = BTreeMap::new();
        params.insert("mid", "m".into());
        params.insert("appid", "1014".into());
        assert_eq!(sign(&params, br#"{"a":1}"#), "82d09af3937eb26650d3dec9272ab8a3");
        assert_eq!(md5_hex(b"abc"), "900150983cd24fb0d6963f7d28e17f72");
        assert_eq!(encoded("a+b/c"), "a%2Bb%2Fc");
    }

    #[test]
    fn reads_a_session_from_the_profiles_cookies() {
        let session = Session::from_cookies(&[
            cookie("KugooID", "123456"),
            cookie("t", "token-value"),
            cookie("mid", "mid-value"),
            cookie("dfid", "dfid-value"),
        ])
        .unwrap();
        assert_eq!(session.userid, "123456");
        assert_eq!(session.token, "token-value");
        assert_eq!(session.mid, "mid-value");
        assert_eq!(session.dfid, "dfid-value");
    }

    #[test]
    fn reads_a_session_from_the_composite_kugoo_cookie() {
        let session = Session::from_cookies(&[cookie("KuGoo", "KugooID=98765&NickName=a%20b&t=tok%2Ben")]).unwrap();
        assert_eq!(session.userid, "98765");
        assert_eq!(session.token, "tok+en");
        // Nothing to sign in with: no session.
        assert!(Session::from_cookies(&[cookie("mid", "m")]).is_err());
    }

    #[test]
    fn reads_cloud_playlist_tracks() {
        let song = json!({
            "hash": "song-hash",
            "name": "歌手 - 歌曲.mp3",
            "fileid": 123,
            "timelen": 210000,
            "singerinfo": [{ "name": "歌手" }],
            "albuminfo": { "name": "专辑" },
            "cover": "https://example.invalid/cover.jpg",
            "album_id": 42,
            "mixsongid": 99,
            "media_privilege": 10,
            "media_pay_type": 1,
        });
        let parsed = track_of_cloud(&song).unwrap();
        assert_eq!(parsed.track.id, "song-hash");
        assert_eq!(parsed.track.title, "歌曲");
        assert_eq!(parsed.track.artist, "歌手");
        assert_eq!(parsed.track.album, "专辑");
        assert_eq!(parsed.track.duration, 210.0);
        assert_eq!(parsed.track.album_id, Some(42));
        assert_eq!(parsed.track.mix_song_id, Some(99));
        assert!(parsed.track.vip);
        assert_eq!(parsed.file_id.as_deref(), Some("123"));
    }

    #[test]
    fn reads_a_daily_recommendation_song() {
        let song = json!({
            "hash": "daily-hash",
            "songname": "Stay Here Forever",
            "filename": "Jewel - Stay Here Forever",
            "singerinfo": [{ "name": "Jewel" }],
            "album_name": "Sweet And Wild",
            "album_id": "2498648",
            "mixsongid": "63333264",
            "time_length": 179,
            "sizable_cover": "http://imge.kugou.com/stdmusic/{size}/cover.jpg",
            "privilege": 10,
            "pay_type": 3,
        });
        let parsed = track_of_cloud(&song).unwrap();
        assert_eq!(parsed.track.title, "Stay Here Forever");
        assert_eq!(parsed.track.artist, "Jewel");
        assert_eq!(parsed.track.album, "Sweet And Wild");
        assert_eq!(parsed.track.duration, 179.0);
        assert_eq!(parsed.track.album_id, Some(2498648));
        assert_eq!(parsed.track.mix_song_id, Some(63333264));
        assert_eq!(parsed.track.cover.as_deref(), Some("http://imge.kugou.com/stdmusic/400/cover.jpg"));
        assert!(parsed.track.vip);
    }

    #[test]
    fn reads_cloud_lists_by_their_kind_before_their_name() {
        let answer = json!({ "data": { "info": [
            { "listid": 7, "name": "别的歌单", "is_def": 0 },
            { "listid": 9, "name": "随便叫什么", "is_def": 2 },
        ] } });
        let lists = array_at(&answer, &[&["data", "info"]]).unwrap();
        let liked = lists.iter().find(|list| number_at(list, &["is_def"]).is_some_and(|kind| kind as i64 == 2));
        assert_eq!(liked.and_then(|list| string_at(list, &["listid"])).as_deref(), Some("9"));
    }

    #[test]
    fn puts_the_list_in_its_own_order_newest_first() {
        let make = |id: &str, sort: Option<f64>| CloudTrack {
            track: Track { id: id.to_string(), ..Track::default() },
            file_id: None,
            sort,
        };
        // As the API hands them over: oldest first, sort counting down from the list's length.
        let mut tracks =
            vec![make("old", Some(2.0)), make("middle", Some(1.0)), make("new", Some(0.0)), make("unsorted", None)];
        in_list_order(&mut tracks);
        let ids: Vec<&str> = tracks.iter().map(|song| song.track.id.as_str()).collect();
        assert_eq!(ids, ["new", "middle", "old", "unsorted"]);
    }
}
