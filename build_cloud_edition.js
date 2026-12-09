const fs = require('fs');
const path = require('path');

const baseDir = __dirname;
const dataDir = path.join(baseDir, 'data');

// Dùng GitHub Pages cho module & assets mà iPhone tải (ổn định/nhanh hơn ở VN so với raw.githubusercontent).
// LƯU Ý: Pages build lại sau mỗi push (chậm vài phút) — chờ Pages cập nhật rồi mới refresh trên iPhone.
const ghRawBase = 'https://tommm1207.github.io/locket-tommm-studio';

const dvRc = JSON.parse(fs.readFileSync(path.join(dataDir, 'duyvinh_rc_output.json'), 'utf8')).entries;
const vpsRc = JSON.parse(fs.readFileSync(path.join(dataDir, 'vps_firebase.json'), 'utf8')).entries;

// =========================================================================
// 1. TÁCH RIÊNG SCRIPT 1: deleteHeader.js (Nhẹ < 1KB - Chống lỗi 304 cache)
// =========================================================================
const deleteHeaderJs = `// Tommm Private - ETag & Compression Stripper (Force full fresh JSON on RevenueCat & Firebase RC)
if (typeof $request === "undefined" || !$request || !$request.headers) {
    $done({});
} else {
    const headersToStrip = new Set([
        "x-revenuecat-etag",
        "if-none-match",
        "if-modified-since",
        "x-goog-if-none-match",
        "etag",
        "accept-encoding"
    ]);
    let modifiedHeaders = Object.assign({}, $request.headers);
    for (let key in modifiedHeaders) {
        if (headersToStrip.has(key.toLowerCase())) {
            modifiedHeaders[key] = undefined;
            delete modifiedHeaders[key];
        }
    }
    $done({ headers: modifiedHeaders });
}
`;
fs.writeFileSync(path.join(baseDir, 'js_tommm_deleteHeader.js'), deleteHeaderJs, 'utf8');

// =========================================================================
// 1b. TÁCH RIÊNG SCRIPT 1b: js_tommm_yt_music.js (Tự động bắt nhạc YouTube / YT Music -> Music Caption)
// =========================================================================
const ytMusicJs = `// Tommm Private - Auto YouTube / YT Music -> Locket Music Caption (v55)
(function () {
    var req = typeof $request !== "undefined" ? $request : null;
    if (!req || !req.url) { $done({}); return; }
    var u = String(req.url);
    var WORKER_BASE = "https://locket-tommm-studio.khoinguyennguyen85.workers.dev";
    var VINYL_ICON_URL = "https://tommm1207.github.io/locket-tommm-studio/assets/captions_anim/vinyl_disc_icon.gif";
    var finished = false;

    function vinylBgUrl(cols, mode) {
        var c0 = String((cols && cols[0]) || "#1E1B4B").replace(/[^0-9a-fA-F]/g, "") || "1E1B4B";
        var c1 = String((cols && cols[1]) || "#4C1D95").replace(/[^0-9a-fA-F]/g, "") || "4C1D95";
        var m = mode === "wave" ? "wave" : "peek";
        return WORKER_BASE + "/studio/vinyl-bg.gif?c0=" + c0 + "&c1=" + c1 + "&mode=" + m + "&v=5";
    }

    function formatTrackLabel(title, artist, maxLen) {
        var t = String(title || "").trim();
        var a = String(artist || "").trim();
        var combined = t;
        if (a && t.indexOf(" - ") === -1 && t.indexOf(" – ") === -1 && t.toLowerCase().indexOf(a.toLowerCase()) === -1) {
            combined = t + " - " + a;
        }
        if (combined.length <= maxLen) return combined;
        var cut = combined.slice(0, maxLen - 1);
        var lastSp = cut.lastIndexOf(" ");
        if (lastSp >= Math.floor(maxLen * 0.55)) cut = cut.slice(0, lastSp);
        cut = cut.replace(/[\\s(\\[\\-–•,|/]+$/, "").trim();
        return cut + "…";
    }

    function finishOnce(res) {
        if (finished) return;
        finished = true;
        try { $done(res || {}); } catch (_) {}
    }

    function isVidChar(b) {
        return (b >= 48 && b <= 57) || (b >= 65 && b <= 90) || (b >= 97 && b <= 122) || b === 45 || b === 95;
    }

    function extractDocIdFromUrl(urlStr) {
        try {
            var m = String(urlStr || "").match(/[?&](?:docid|v)=([A-Za-z0-9_-]{11})(?:&|$|#)/);
            if (m && m[1]) return m[1];
        } catch (_) {}
        return "";
    }

    function extractVideoId() {
        var fromUrl = extractDocIdFromUrl(u);
        if (fromUrl) return fromUrl;
        try {
            if (typeof req.body === "string" && req.body.length > 0) {
                var m = req.body.match(/"videoId"\\s*:\\s*"([A-Za-z0-9_-]{11})"/);
                if (m && m[1]) return m[1];
            }
        } catch (_) {}
        try {
            var raw = req.bodyBytes;
            if (raw && raw.byteLength >= 13) {
                var bytes = new Uint8Array(raw);
                for (var i = 0; i <= bytes.length - 13; i++) {
                    if ((bytes[i] === 0x12 || bytes[i] === 0x0a) && bytes[i + 1] === 0x0b) {
                        var ok = true;
                        var s = "";
                        for (var j = 0; j < 11; j++) {
                            var c = bytes[i + 2 + j];
                            if (!isVidChar(c)) { ok = false; break; }
                            s += String.fromCharCode(c);
                        }
                        if (ok) return s;
                    }
                }
            }
        } catch (_) {}
        return "";
    }

    var isPlaybackUrl = /^https?:\\/\\/(s|www|music|m)\\.youtube\\.com\\/api\\/stats\\/(playback|watchtime|qoe)/i.test(u);
    var isPlayerUrl = /(youtubei\\.googleapis\\.com|music\\.youtube\\.com)\\/youtubei\\/v1\\/(player|get_watch)/i.test(u);
    var isSpotifyUrl = /^https?:\\/\\/(spclient\\.wg\\.spotify\\.com|[a-z0-9-]+-spclient\\.spotify\\.com(?::443)?)\\/.*(color-lyrics|canvaz|metadata\\/4\\/track|spotify(?::|%3a)track(?::|%3a)|\\/track\\/)/i.test(u);
    var amMatch = u.match(/^https?:\\/\\/amp-api\\.music\\.apple\\.com\\/v1\\/catalog\\/([a-z]{2})\\/songs(?:\\/(\\d+)|\\?(?:.*&)?ids=(\\d+)(?:&|$))/i);

    function isAlnumChar(b) {
        return (b >= 48 && b <= 57) || (b >= 65 && b <= 90) || (b >= 97 && b <= 122);
    }

    function extractSpotifyId() {
        var mu = u.match(/(?:spotify(?::|%3A)track(?::|%3A)|\\/track\\/)([A-Za-z0-9]{22})/i);
        if (mu && mu[1]) return mu[1];
        try {
            if (typeof req.body === "string" && req.body.length > 0) {
                var mbCur = req.body.match(/"(?:currently_playing_item|track)"[^{}]{0,40}\\{[^}]{0,280}spotify(?::|%3A)track(?::|%3A)([A-Za-z0-9]{22})/i);
                if (mbCur && mbCur[1]) return mbCur[1];
                var mb = req.body.match(/(?:spotify(?::|%3A)track(?::|%3A)|\\/track\\/)([A-Za-z0-9]{22})/i);
                if (mb && mb[1]) return mb[1];
            }
        } catch (_) {}
        try {
            var rawSp = req.bodyBytes;
            if (rawSp && rawSp.byteLength >= 36) {
                var bytes = new Uint8Array(rawSp);
                var pfx = "spotify:track:";
                for (var i = 0; i <= bytes.length - 36; i++) {
                    var okPfx = true;
                    for (var p = 0; p < 14; p++) {
                        if (bytes[i + p] !== pfx.charCodeAt(p)) { okPfx = false; break; }
                    }
                    if (!okPfx) continue;
                    var spId = "";
                    var okId = true;
                    for (var k = 0; k < 22; k++) {
                        var ch = bytes[i + 14 + k];
                        if (!isAlnumChar(ch)) { okId = false; break; }
                        spId += String.fromCharCode(ch);
                    }
                    if (okId) return spId;
                }
            }
        } catch (_) {}
        return "";
    }

    function simpleNorm(s) {
        var out = String(s || "");
        try { out = out.normalize("NFD").replace(/[\\u0300-\\u036f]/g, ""); } catch (_) {}
        return out
            .replace(/đ/g, "d")
            .replace(/Đ/g, "D")
            .toLowerCase()
            .replace(/[^a-z0-9\\uac00-\\ud7a3\\u4e00-\\u9fff\\u3040-\\u30ff\\uff00-\\uffef]+/g, " ")
            .replace(/^\\s+|\\s+$/g, "");
    }

    function compactNormEs5(s) {
        return simpleNorm(s).replace(/\\s+/g, "");
    }

    var NOISE_WORDS_MAP = {
        remix:1, mix:1, edit:1, version:1, ver:1, live:1, cover:1, official:1, mv:1,
        audio:1, video:1, lyrics:1, lyric:1, feat:1, ft:1, prod:1, dj:1, vinahouse:1,
        lofi:1, sped:1, up:1, slowed:1, reverb:1, acoustic:1, karaoke:1, instrumental:1,
        media:1, music:1, channel:1, records:1, entertainment:1, studio:1, ost:1,
        tik:1, tok:1, tiktok:1, mashup:1, medley:1, extended:1, radio:1, full:1, hd:1, "4k":1
    };

    function stripBracketsEs5(s) {
        return String(s || "")
            .replace(/\\([^)]*\\)/g, " ")
            .replace(/\\[[^\\]]*\\]/g, " ")
            .replace(/【[^】]*】/g, " ")
            .replace(/\\s+/g, " ")
            .replace(/^\\s+|\\s+$/g, "");
    }

    function isNoisyChannelEs5(s) {
        return /\\b(media|music|channel|official|tv|records|ent|entertainment|studio|remix|dj|audio|lyrics?|vpop|nhac|youtube|topic)\\b/i.test(simpleNorm(s));
    }

    function extractBracketTermsEs5(s) {
        var raw = String(s || "");
        var ms = raw.match(/[([【][^)\\]】]+[)\\]】]/g) || [];
        var out = [];
        for (var i = 0; i < ms.length; i++) {
            var inner = ms[i].replace(/^[([【]|[)\\]】]$/g, "").replace(/^\\s+|\\s+$/g, "");
            if (!inner || !/[a-zA-Z]/.test(inner)) continue;
            var ws = simpleNorm(inner).split(/\\s+/);
            var cleanWs = [];
            for (var j = 0; j < ws.length; j++) {
                if (ws[j] && !NOISE_WORDS_MAP[ws[j]]) cleanWs.push(ws[j]);
            }
            if (cleanWs.length > 0 && out.indexOf(inner) === -1) out.push(inner);
        }
        return out;
    }

    function filterNoiseWordsEs5(normStr) {
        var arr = String(normStr || "").split(/\\s+/);
        var out = [];
        for (var i = 0; i < arr.length; i++) {
            var w = arr[i];
            if (w.length >= 2 && !NOISE_WORDS_MAP[w]) out.push(w);
        }
        return out;
    }

    function splitArtistPartsEs5(s) {
        var raw = String(s || "").split(/\\s*(?:,|&|\\/|·|;|\\b(?:ft\\.?|feat\\.?|featuring|with|vs\\.?|x)\\b)\\s*/i);
        var out = [];
        for (var i = 0; i < raw.length; i++) {
            var p = raw[i].replace(/^\\s+|\\s+$/g, "");
            if (p && compactNormEs5(p).length >= 2 && simpleNorm(p) !== "youtube") out.push(p);
        }
        return out;
    }

    function artistMatchEs5(expectedArtist, candArtist) {
        if (!expectedArtist || !candArtist) return false;
        var expParts = splitArtistPartsEs5(expectedArtist);
        var candParts = splitArtistPartsEs5(candArtist);
        if (expParts.length === 0 || candParts.length === 0) return false;
        for (var ei = 0; ei < expParts.length; ei++) {
            var epC = compactNormEs5(expParts[ei]);
            if (epC.length < 2) continue;
            var epWords = filterNoiseWordsEs5(simpleNorm(expParts[ei]));
            for (var ci = 0; ci < candParts.length; ci++) {
                var cpC = compactNormEs5(candParts[ci]);
                if (cpC.length < 2) continue;
                if (epC === cpC) return true;
                if ((epC.length >= 4 && cpC.indexOf(epC) !== -1) || (cpC.length >= 4 && epC.indexOf(cpC) !== -1)) return true;
                var cpWords = filterNoiseWordsEs5(simpleNorm(candParts[ci]));
                if (epWords.length === 1 && cpWords.length === 1 && epWords[0] === cpWords[0] && epWords[0].length >= 2) {
                    return true;
                }
                if (epWords.length >= 2 && cpWords.length >= 2) {
                    var cMap = {};
                    for (var wi = 0; wi < cpWords.length; wi++) cMap[cpWords[wi]] = true;
                    var shared = 0;
                    for (var wj = 0; wj < epWords.length; wj++) {
                        var ew = epWords[wj];
                        if ((ew.length >= 3 || (/[\\uac00-\\ud7a3\\u4e00-\\u9fff\\u3040-\\u30ff]/.test(ew) && ew.length >= 2)) && cMap[ew]) shared++;
                    }
                    if (shared >= 2 || shared >= Math.min(epWords.length, cpWords.length)) return true;
                }
            }
        }
        return false;
    }

    function titleTokenMatch(qTitle, candTitle) {
        var qCore = simpleNorm(stripBracketsEs5(qTitle) || qTitle);
        var cCore = simpleNorm(stripBracketsEs5(candTitle) || candTitle);
        if (!qCore || !cCore) return false;
        if (qCore.length >= 4 && (cCore === qCore || cCore.indexOf(qCore) !== -1 || (cCore.length >= 4 && qCore.indexOf(cCore) !== -1 && cCore.length >= Math.ceil(qCore.length * 0.65)))) {
            return true;
        }
        var qWords = filterNoiseWordsEs5(qCore);
        if (qWords.length === 0) qWords = simpleNorm(qTitle).split(/\\s+/);
        var cWords = filterNoiseWordsEs5(cCore);
        if (cWords.length === 0) cWords = simpleNorm(candTitle).split(/\\s+/);
        var cMap = {};
        for (var ci = 0; ci < cWords.length; ci++) {
            if (cWords[ci].length >= 2) cMap[cWords[ci]] = true;
        }
        var validQ = 0;
        var matched = 0;
        for (var qi = 0; qi < qWords.length; qi++) {
            var qw = qWords[qi];
            if (qw.length < 2) continue;
            validQ++;
            if (cMap[qw]) matched++;
        }
        if (validQ === 0) return false;
        return matched >= Math.ceil(validQ * 0.65) && (validQ < 2 || matched >= 2);
    }

    function pickBestItunesHit(resList, track, extraTitles) {
        if (!Array.isArray(resList) || resList.length === 0) return null;
        var hasReliableArtist = !!(track.artist && track.artist !== "YouTube" && !isNoisyChannelEs5(track.artist) && !track.isRemix);
        var qTitle = String((track.isRemix && track.searchTitle) ? track.searchTitle : (track.title || ""));
        var qTitleNorm = simpleNorm(stripBracketsEs5(qTitle) || qTitle);
        var qLower = qTitle.toLowerCase();
        var best = null;
        var bestScore = -1;
        for (var i = 0; i < resList.length; i++) {
            var h = resList[i];
            if (!h || !h.trackName || (!h.previewUrl && !h.trackViewUrl)) continue;
            var titleOk = titleTokenMatch(qTitle, h.trackName);
            var viaBracket = false;
            if (!titleOk && Array.isArray(extraTitles)) {
                for (var bi = 0; bi < extraTitles.length; bi++) {
                    if (titleTokenMatch(extraTitles[bi], h.trackName)) {
                        titleOk = true;
                        viaBracket = true;
                        break;
                    }
                }
            }
            if (!titleOk) continue;
            var artistOk = hasReliableArtist ? artistMatchEs5(track.artist, h.artistName || "") : false;
            if (hasReliableArtist && !artistOk) continue;
            var cNorm = simpleNorm(stripBracketsEs5(h.trackName) || h.trackName);
            var score = (cNorm && qTitleNorm && cNorm === qTitleNorm) ? 50 : (viaBracket ? 35 : 40);
            if (artistOk) score += 100;
            if (h.previewUrl) score += 15;
            var cLower = String(h.trackName || "").toLowerCase();
            var cArtLower = String(h.artistName || "").toLowerCase();
            if (track.isRemix && !/\\b(remix|karaoke|instrumental|piano|cover|live|vinahouse|lofi|sped\\s*up|slowed)\\b/i.test(cLower) && !/\\b(remix|dj)\\b/i.test(cArtLower)) {
                score += 20;
            }
            if (/\\b(karaoke|instrumental|piano|lullaby|8-?bit|ringtone|tribute|cover)\\b/i.test(cLower) && !/\\b(karaoke|instrumental|piano|lullaby|8-?bit|ringtone|tribute|cover)\\b/i.test(qLower)) {
                score -= 40;
            }
            if (/\\blive\\b/i.test(cLower) && !/\\blive\\b/i.test(qLower)) {
                score -= 15;
            }
            if (score > bestScore) {
                bestScore = score;
                best = h;
            }
        }
        return bestScore > 0 ? best : null;
    }

    function saveTrackStores(tr) {
        if (!tr || !tr.title || typeof $persistentStore === "undefined") return;
        try {
            if (!tr.ts) tr.ts = Date.now();
            var serialized = JSON.stringify(tr);
            // tommm_yt_now_playing = LATEST (bài mới nhất bất kể nguồn, giữ tên cũ cho tương thích ngược).
            $persistentStore.write(serialized, "tommm_yt_now_playing");
            // Tách KEY RIÊNG theo đúng nguồn -> 3 ô nhạc (Spotify / YouTube / Apple Music) không đè chéo nhau.
            var isSp = !!(tr.platform === "spotify" || tr.spotifyId);
            var isYt = !!(tr.platform === "youtube" || tr.videoId);
            if (isSp) {
                $persistentStore.write(serialized, "tommm_sp_now_playing");
            } else if (isYt) {
                $persistentStore.write(serialized, "tommm_yt_only");
            } else {
                $persistentStore.write(serialized, "tommm_am_only");
            }
        } catch (_) {}
    }

    function enrichTrackOnDevice(track, doneCb, maxWaitMs) {
        if (!track || !track.title || typeof $httpClient === "undefined") {
            doneCb(track);
            return;
        }
        var isSpotify = !!(track.platform === "spotify" || track.spotifyId);
        var hasAppleUrl = !!(track.appleMusicUrl && String(track.appleMusicUrl).indexOf("music.apple.com") !== -1);
        var hasItunesPreview = !!(track.previewUrl && String(track.previewUrl).indexOf("itunes.apple.com") !== -1);
        var hasAppleIcon = !!(track.artworkUrl && String(track.artworkUrl).indexOf("mzstatic.com") !== -1);
        var hasAppleId = !!(track.appleMusicId || (track.appleMusicUrl && /[?&]i=\\d+|\\/song\\/\\d+/.test(track.appleMusicUrl)));
        var hasValidPreview = !!(track.previewUrl && (
            String(track.previewUrl).indexOf("p.scdn.co") !== -1 ||
            String(track.previewUrl).indexOf("itunes.apple.com") !== -1 ||
            String(track.previewUrl).indexOf("/studio/preview.mp3") !== -1
        ));
        if (isSpotify) {
            if (hasValidPreview && (track.spotifyUrl || track.spotifyId) && track.title !== "YouTube Music") {
                doneCb(track);
                return;
            }
        } else {
            if (hasAppleUrl && hasItunesPreview && hasAppleIcon && hasAppleId && track.title !== "YouTube Music") {
                doneCb(track);
                return;
            }
        }
        var completed = false;
        var finishEnrich = function () {
            if (completed) return;
            completed = true;
            if (eTimer && typeof clearTimeout !== "undefined") clearTimeout(eTimer);
            saveTrackStores(track);
            doneCb(track);
        };
        var eTimer = typeof setTimeout !== "undefined" ? setTimeout(finishEnrich, maxWaitMs || 2400) : null;
        var lookupTitle = (track.isRemix && track.searchTitle) ? track.searchTitle : track.title;
        var coreTitle = stripBracketsEs5(lookupTitle) || lookupTitle;
        var bracketTerms = extractBracketTermsEs5(lookupTitle);
        var hasReliableArt = !!(track.artist && track.artist !== "YouTube" && !isNoisyChannelEs5(track.artist) && !track.isRemix);
        var qList = [];
        var pushQ = function (s) {
            var val = String(s || "").replace(/\\s+/g, " ").replace(/^\\s+|\\s+$/g, "");
            if (val && qList.indexOf(val) === -1) qList.push(val);
        };
        if (track.isRemix) {
            pushQ(coreTitle);
            if (track.artist && track.artist !== "YouTube" && !isNoisyChannelEs5(track.artist) && !/\\b(remix|dj)\\b/i.test(track.artist)) {
                pushQ(coreTitle + " " + track.artist);
            }
        } else {
            if (hasReliableArt) {
                pushQ(coreTitle + " " + track.artist);
                for (var bi = 0; bi < bracketTerms.length; bi++) {
                    pushQ(bracketTerms[bi] + " " + track.artist);
                }
            }
            if (/\\bremix\\b/i.test(lookupTitle)) {
                pushQ(coreTitle + " Remix");
            }
            pushQ(coreTitle);
            for (var bj = 0; bj < bracketTerms.length; bj++) {
                pushQ(bracketTerms[bj]);
            }
        }
        var usFallbackQ = qList[0] || coreTitle;
        var uaHdrs = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "Accept": "application/json"
        };
        var applyItunesHit = function (h) {
            if (!h) return false;
            if (h.previewUrl) track.previewUrl = h.previewUrl;
            if (h.artworkUrl100 && (!isSpotify || !track.artworkUrl || track.artworkUrl.indexOf("ytimg.com") !== -1)) {
                track.artworkUrl = String(h.artworkUrl100).replace("100x100bb", "600x600bb");
            }
            if (h.trackViewUrl) track.appleMusicUrl = h.trackViewUrl;
            if (h.trackId) track.appleMusicId = String(h.trackId);
            return true;
        };
        var runQueryList = function (cc, idx, onAllMiss) {
            if (idx >= qList.length) {
                if (onAllMiss) onAllMiss();
                else finishEnrich();
                return;
            }
            $httpClient.get({
                url: "https://itunes.apple.com/search?term=" + encodeURIComponent(qList[idx]) + "&country=" + cc + "&media=music&entity=song&limit=10",
                headers: uaHdrs
            }, function (err, resp, body) {
                var matched = false;
                try {
                    if (!err && body) {
                        var j = JSON.parse(body);
                        var hit = pickBestItunesHit((j && j.results) || [], track, bracketTerms);
                        if (hit) matched = applyItunesHit(hit);
                    }
                } catch (_) {}
                if (matched) finishEnrich();
                else runQueryList(cc, idx + 1, onAllMiss);
            });
        };
        var searchUsFallback = function () {
            $httpClient.get({
                url: "https://itunes.apple.com/search?term=" + encodeURIComponent(usFallbackQ) + "&country=US&media=music&entity=song&limit=10",
                headers: uaHdrs
            }, function (uErr, uResp, uBody) {
                try {
                    if (!uErr && uBody) {
                        var uj = JSON.parse(uBody);
                        var uHit = pickBestItunesHit((uj && uj.results) || [], track, bracketTerms);
                        if (uHit) applyItunesHit(uHit);
                    }
                } catch (_) {}
                finishEnrich();
            });
        };
        if (track.appleMusicId && !isSpotify) {
            $httpClient.get({
                url: "https://itunes.apple.com/lookup?id=" + encodeURIComponent(String(track.appleMusicId)) + "&country=VN",
                headers: uaHdrs
            }, function (err, resp, body) {
                var hitOk = false;
                try {
                    if (!err && body) {
                        var jl = JSON.parse(body);
                        var hl = jl && jl.results && jl.results[0];
                        if (hl && hl.trackName) {
                            if (hl.trackName && track.title === "YouTube Music") track.title = hl.trackName;
                            if (hl.artistName && (!track.artist || track.artist === "YouTube")) track.artist = hl.artistName;
                            if (hl.previewUrl) track.previewUrl = hl.previewUrl;
                            if (hl.artworkUrl100) track.artworkUrl = String(hl.artworkUrl100).replace("100x100bb", "600x600bb");
                            if (hl.trackViewUrl) track.appleMusicUrl = hl.trackViewUrl;
                            if (hl.trackId) track.appleMusicId = String(hl.trackId);
                            hitOk = !!(track.previewUrl && track.appleMusicUrl);
                        }
                    }
                } catch (_) {}
                if (hitOk) finishEnrich();
                else runQueryList("VN", 0, searchUsFallback);
            });
        } else {
            runQueryList("VN", 0, searchUsFallback);
        }
    }

    // Mode 1: Sniff YouTube / YouTube Music playback & player requests (await HTTP callback before $done)
    if (isPlaybackUrl || isPlayerUrl) {
        try {
            if (isPlaybackUrl && /[?&](?:adcontext|adformat|ad_cpn)=/i.test(u)) {
                finishOnce({});
                return;
            }
            var vid = extractVideoId();
            if (!vid || typeof $httpClient === "undefined" || typeof $persistentStore === "undefined") {
                finishOnce({});
                return;
            }
            var rawExisting = $persistentStore.read("tommm_yt_only") || $persistentStore.read("tommm_yt_now_playing");
            if (rawExisting) {
                try {
                    var ex = JSON.parse(rawExisting);
                    if (ex && ex.videoId === vid && ex.title && ex.schemaVer === 11 && ex.appleMusicUrl && ex.appleMusicUrl.indexOf("music.apple.com") !== -1 && (Date.now() - Number(ex.ts || 0)) < 300000) {
                        ex.ts = Date.now();
                        saveTrackStores(ex);
                        finishOnce({});
                        return;
                    }
                } catch (_) {}
            }
            var timer = typeof setTimeout !== "undefined" ? setTimeout(function () { finishOnce({}); }, 4500) : null;
            $httpClient.post({
                url: WORKER_BASE + "/studio/yt-now-playing",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ videoId: vid })
            }, function (err, resp, data) {
                var savedTrack = null;
                try {
                    if (!err && data) {
                        var parsed = JSON.parse(data);
                        if (parsed && parsed.ok && parsed.track && parsed.track.title) {
                            savedTrack = parsed.track;
                            saveTrackStores(savedTrack);
                            try { console.log("[TommmYT] Saved: " + savedTrack.title + " - " + (savedTrack.artist || "")); } catch (_) {}
                        }
                    }
                } catch (_) {}
                if (savedTrack) {
                    enrichTrackOnDevice(savedTrack, function () {
                        if (timer && typeof clearTimeout !== "undefined") clearTimeout(timer);
                        finishOnce({});
                    }, 2400);
                } else {
                    if (timer && typeof clearTimeout !== "undefined") clearTimeout(timer);
                    finishOnce({});
                }
            });
            return;
        } catch (_) {
            finishOnce({});
            return;
        }
    }

    // Mode 1B: Sniff Spotify playback requests (*spclient.spotify.com) -> /studio/yt-now-playing
    if (isSpotifyUrl) {
        try {
            var spId = extractSpotifyId();
            if (!spId || typeof $httpClient === "undefined" || typeof $persistentStore === "undefined") {
                finishOnce({});
                return;
            }
            var rawExSp = $persistentStore.read("tommm_sp_now_playing") || $persistentStore.read("tommm_yt_now_playing");
            if (rawExSp) {
                try {
                    var exSp = JSON.parse(rawExSp);
                    if (exSp && exSp.spotifyId === spId && exSp.title && exSp.schemaVer === 11 && exSp.spotifyUrl && exSp.previewUrl && (Date.now() - Number(exSp.ts || 0)) < 300000) {
                        exSp.ts = Date.now();
                        saveTrackStores(exSp);
                        finishOnce({});
                        return;
                    }
                } catch (_) {}
            }
            var spTimer = typeof setTimeout !== "undefined" ? setTimeout(function () { finishOnce({}); }, 4500) : null;
            $httpClient.post({
                url: WORKER_BASE + "/studio/yt-now-playing",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ spotifyId: spId })
            }, function (err, resp, data) {
                var savedSp = null;
                try {
                    if (!err && data) {
                        var parsed = JSON.parse(data);
                        if (parsed && parsed.ok && parsed.track && parsed.track.title) {
                            savedSp = parsed.track;
                            saveTrackStores(savedSp);
                            try { console.log("[TommmSP] Saved: " + savedSp.title + " - " + (savedSp.artist || "")); } catch (_) {}
                        }
                    }
                } catch (_) {}
                if (savedSp) {
                    enrichTrackOnDevice(savedSp, function () {
                        if (spTimer && typeof clearTimeout !== "undefined") clearTimeout(spTimer);
                        finishOnce({});
                    }, 2400);
                } else {
                    if (spTimer && typeof clearTimeout !== "undefined") clearTimeout(spTimer);
                    finishOnce({});
                }
            });
            return;
        } catch (_) {
            finishOnce({});
            return;
        }
    }

    // Mode 1C: Sniff Apple Music catalog single-song requests (amp-api.music.apple.com) -> /studio/yt-now-playing
    if (amMatch) {
        try {
            var amCountry = String(amMatch[1] || "vn").toLowerCase();
            var amId = String(amMatch[2] || amMatch[3] || "").trim();
            if (!amId || typeof $httpClient === "undefined" || typeof $persistentStore === "undefined") {
                finishOnce({});
                return;
            }
            var rawExAm = $persistentStore.read("tommm_am_only") || $persistentStore.read("tommm_yt_now_playing");
            if (rawExAm) {
                try {
                    var exAm = JSON.parse(rawExAm);
                    if (exAm && exAm.appleMusicId === amId && exAm.title && exAm.schemaVer === 11 && exAm.appleMusicUrl && exAm.appleMusicUrl.indexOf("music.apple.com") !== -1 && (Date.now() - Number(exAm.ts || 0)) < 300000) {
                        exAm.ts = Date.now();
                        saveTrackStores(exAm);
                        finishOnce({});
                        return;
                    }
                } catch (_) {}
            }
            var amTimer = typeof setTimeout !== "undefined" ? setTimeout(function () { finishOnce({}); }, 4500) : null;
            var sendAmToWorker = function (preMeta) {
                var bodyObj = { appleId: amId, country: amCountry };
                if (preMeta) {
                    if (preMeta.title) bodyObj.title = preMeta.title;
                    if (preMeta.artist) bodyObj.artist = preMeta.artist;
                    if (preMeta.previewUrl) bodyObj.previewUrl = preMeta.previewUrl;
                    if (preMeta.appleMusicUrl) bodyObj.appleMusicUrl = preMeta.appleMusicUrl;
                    if (preMeta.artworkUrl) bodyObj.artworkUrl = preMeta.artworkUrl;
                    bodyObj.appleMusicId = amId;
                }
                $httpClient.post({
                    url: WORKER_BASE + "/studio/yt-now-playing",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(bodyObj)
                }, function (err, resp, data) {
                    var savedAm = null;
                    try {
                        if (!err && data) {
                            var parsed = JSON.parse(data);
                            if (parsed && parsed.ok && parsed.track && parsed.track.title) {
                                savedAm = parsed.track;
                                saveTrackStores(savedAm);
                                try { console.log("[TommmAM] Saved: " + savedAm.title + " - " + (savedAm.artist || "")); } catch (_) {}
                            }
                        }
                    } catch (_) {}
                    if (savedAm) {
                        enrichTrackOnDevice(savedAm, function () {
                            if (amTimer && typeof clearTimeout !== "undefined") clearTimeout(amTimer);
                            finishOnce({});
                        }, 2000);
                    } else {
                        if (amTimer && typeof clearTimeout !== "undefined") clearTimeout(amTimer);
                        finishOnce({});
                    }
                });
            };
            $httpClient.get({
                url: "https://itunes.apple.com/lookup?id=" + encodeURIComponent(amId) + "&country=" + encodeURIComponent(amCountry),
                headers: {
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
                    "Accept": "application/json"
                }
            }, function (lErr, lResp, lBody) {
                var pre = null;
                try {
                    if (!lErr && lBody) {
                        var jl = JSON.parse(lBody);
                        var hl = jl && jl.results && jl.results[0];
                        if (hl && hl.trackName) {
                            pre = {
                                title: hl.trackName,
                                artist: hl.artistName || "",
                                previewUrl: hl.previewUrl || "",
                                appleMusicUrl: hl.trackViewUrl || "",
                                artworkUrl: hl.artworkUrl100 ? String(hl.artworkUrl100).replace("100x100bb", "600x600bb") : ""
                            };
                        }
                    }
                } catch (_) {}
                sendAmToWorker(pre);
            });
            return;
        } catch (_) {
            finishOnce({});
            return;
        }
    }

    function findOverlaysArrays(node, out, depth) {
        if (!node || typeof node !== "object" || depth > 5) return;
        if (Array.isArray(node.overlays)) out.push(node.overlays);
        var keys = Object.keys(node);
        for (var i = 0; i < keys.length; i++) {
            var v = node[keys[i]];
            if (v && typeof v === "object" && !Array.isArray(v)) findOverlaysArrays(v, out, depth + 1);
        }
    }

    function isLocketSafeStaticUrl(uStr) {
        return /^https:\\/\\/(?:public\\.locketcamera\\.com|storage\\.googleapis\\.com|firebasestorage\\.googleapis\\.com)\\//i.test(String(uStr || ""));
    }

    function applyNativeMusicOverlay(ov, track, bgCols) {
        var songTitle = String(track.title || "YouTube Music").trim();
        var songArtist = String(track.artist || "YouTube").trim();
        var fullLabel = (songArtist && songArtist !== "YouTube" && songTitle.toLowerCase().indexOf(songArtist.toLowerCase()) === -1)
            ? (songTitle + " " + songArtist)
            : songTitle;
        var prevMax = ov && ov.data && ov.data.max_lines;
        var maxLinesVal = (prevMax && typeof prevMax === "object")
            ? prevMax
            : { "@type": "type.googleapis.com/google.protobuf.Int64Value", "value": "1" };
        // GUARD: caption:music RỖNG (không preview, không spotify/apple url) sẽ bị Locket server DROP
        // (overlayCount:0 -> mất sạch caption). Khi tìm bài thất bại -> giữ overlay dạng text hợp lệ
        // (caption:music_text đơn giản, nền màu bìa) để KHÔNG mất chữ bài hát người dùng gõ.
        var hasPreview = !!(track.previewUrl && String(track.previewUrl).indexOf("http") === 0);
        var isSpotifyReady = !!((track.platform === "spotify" || track.spotifyId) && (track.spotifyUrl || track.spotifyId));
        var hasAmUrl = !!(track.appleMusicUrl && String(track.appleMusicUrl).indexOf("music.apple.com") !== -1);
        if (!hasPreview && !isSpotifyReady && !hasAmUrl) {
            // Không đủ dữ liệu nhạc native -> dựng ov.data GIỐNG HỆT caption:music_now_playing (static_content + star_sign + music.note)
            // đã kiểm chứng đậu 100% trên server Locket, giới hạn text <= 54 ký tự để không bao giờ bị overlayCount:0.
            var shortLabel = formatTrackLabel(songTitle, songArtist, 54);
            var safeCols = (Array.isArray(bgCols) && bgCols.length >= 2 && /^#[0-9A-Fa-f]{6}$/.test(String(bgCols[0] || "")) && /^#[0-9A-Fa-f]{6}$/.test(String(bgCols[1] || "")))
                ? [String(bgCols[0]), String(bgCols[1])]
                : ["#0E0C12", "#4A3219"];
            ov.overlay_id = "caption:music_now_playing";
            ov.alt_text = shortLabel;
            ov.data = {
                type: "static_content",
                text: shortLabel,
                max_lines: maxLinesVal,
                text_color: "#FFFFFF",
                icon: isLocketSafeStaticUrl(track.artworkUrl)
                    ? { type: "image", data: track.artworkUrl, source: "url" }
                    : { type: "sf_symbol", data: "waveform" },
                background: {
                    colors: safeCols,
                    image: { type: "image", data: "star_sign_background", source: "local" }
                }
            };
            return shortLabel;
        }
        ov.overlay_id = "caption:music";
        ov.alt_text = fullLabel;
        var isSpotifyTrack = !!(track.platform === "spotify" || track.spotifyId);
        var payloadObj = {
            song_title: songTitle,
            artist: songArtist,
            preview_url: track.previewUrl || "",
            isrc: track.isrc || ""
        };
        if (isSpotifyTrack) {
            payloadObj.spotify_url = track.spotifyUrl || ("https://open.spotify.com/track/" + track.spotifyId);
        } else {
            if (track.appleMusicUrl && String(track.appleMusicUrl).indexOf("music.apple.com") !== -1) {
                payloadObj.apple_music_url = track.appleMusicUrl;
            }
            var amIdVal = String(track.appleMusicId || "").trim();
            if (!amIdVal && track.appleMusicUrl) {
                var amIdM = String(track.appleMusicUrl).match(/[?&]i=(\\d+)|\\/song\\/(\\d+)/);
                if (amIdM) amIdVal = amIdM[1] || amIdM[2] || "";
            }
            if (amIdVal) {
                payloadObj.apple_music_id = amIdVal;
            }
        }
        ov.data = {
            type: "music",
            text: fullLabel,
            text_color: "#FFFFFFE6",
            max_lines: maxLinesVal,
            background: {
                material_blur: "regular",
                colors: Array.isArray(bgCols) && bgCols.length >= 2 ? bgCols.slice(0, 2) : ["#1E1B4B", "#4C1D95"]
            },
            icon: track.artworkUrl
                ? { type: "image", data: track.artworkUrl, source: "url" }
                : { type: "sf_symbol", data: "music.note" },
            payload: payloadObj
        };
        return formatTrackLabel(songTitle, songArtist, 72);
    }

    // Mode 2 & Mode 3: postMoment / createMoment (http-response logger OR http-request overlay mutator)
    if (/\\/(?:postMoment\\w*|createMoment\\w*)/i.test(u)) {
        if (typeof $response !== "undefined" && $response && typeof $response.body === "string") {
            try {
                var resObj = JSON.parse($response.body || "{}");
                var resOverlayLists = [];
                findOverlaysArrays(resObj, resOverlayLists, 0);
                var captured = [];
                var overlayIds = [];
                for (var rl = 0; rl < resOverlayLists.length; rl++) {
                    var rList = resOverlayLists[rl];
                    for (var rk = 0; rk < rList.length; rk++) {
                        var ro = rList[rk];
                        if (!ro || !ro.overlay_id) continue;
                        overlayIds.push(ro.overlay_id);
                        if (ro.overlay_id === "caption:music" || ro.overlay_id.indexOf("yt_") !== -1 || ro.overlay_id.indexOf("sp_") !== -1) {
                            var rd = ro.data || {};
                            var rp = rd.payload || {};
                            captured.push({
                                overlay_id: ro.overlay_id,
                                data_type: rd.type || "",
                                data_keys: Object.keys(rd),
                                text: rd.text || "",
                                payload_keys: Object.keys(rp),
                                apple_music_url: rp.apple_music_url || "",
                                apple_music_id: rp.apple_music_id || "",
                                spotify_url: rp.spotify_url || "",
                                isrc: rp.isrc || "",
                                has_preview: !!rp.preview_url,
                                bg_keys: rd.background ? Object.keys(rd.background) : [],
                                has_bg_image: !!(rd.background && rd.background.image)
                            });
                        }
                    }
                }
                if (typeof $httpClient !== "undefined") {
                    var resTimer = typeof setTimeout !== "undefined" ? setTimeout(function () { finishOnce({}); }, 250) : null;
                    $httpClient.post({
                        url: WORKER_BASE + "/studio/music-schema-log",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            phase: "postMoment_res",
                            urlPath: u.replace(/\\?.*$/, "").split("/").slice(-1)[0],
                            status: $response.status || 0,
                            overlayCount: overlayIds.length,
                            overlayIds: overlayIds,
                            returnedOverlays: captured,
                            bodyPreview: captured.length === 0 ? String($response.body || "").slice(0, 320) : ""
                        })
                    }, function () {
                        if (resTimer && typeof clearTimeout !== "undefined") clearTimeout(resTimer);
                        finishOnce({});
                    });
                    return;
                }
            } catch (_) {}
            finishOnce({});
            return;
        }
        try {
            if (typeof req.body !== "string" || !req.body) { finishOnce({}); return; }
            var bodyObj = JSON.parse(req.body);
            var overlayLists = [];
            findOverlaysArrays(bodyObj, overlayLists, 0);
            if (overlayLists.length === 0) { finishOnce({}); return; }

            var changed = false;
            var replacedWith = "";
            var hasNativeMusicLog = false;
            var pendingUpgradeOvs = [];
            var cachedTrackForUpgrade = null;
            var mutatedOvRef = null;
            var sanitizedStatic = false;
            for (var li = 0; li < overlayLists.length; li++) {
                var overlays = overlayLists[li];
                for (var k = 0; k < overlays.length; k++) {
                    var ov = overlays[k];
                    if (!ov) continue;
                    var describeVal = function (v, d) {
                        if (d > 4 || v == null) return v === null ? "null" : typeof v;
                        if (Array.isArray(v)) return v.length ? [describeVal(v[0], d + 1)] : [];
                        if (typeof v === "object") {
                            var out = {};
                            var ks = Object.keys(v);
                            for (var x = 0; x < ks.length; x++) out[ks[x]] = describeVal(v[ks[x]], d + 1);
                            return out;
                        }
                        return typeof v;
                    };
                    if (ov.overlay_id === "caption:music" && typeof $httpClient !== "undefined") {
                        hasNativeMusicLog = true;
                        var logTimer = typeof setTimeout !== "undefined" ? setTimeout(function () { finishOnce({}); }, 800) : null;
                        $httpClient.post({
                            url: WORKER_BASE + "/studio/music-schema-log",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ dataKeys: Object.keys(bodyObj.data || {}), overlaySchema: describeVal(ov, 0) })
                        }, function () {
                            if (logTimer && typeof clearTimeout !== "undefined") clearTimeout(logTimer);
                            finishOnce({});
                        });
                    }
                    var isVinylIconMode = ov.overlay_id === "caption:yt_vinyl_spin";
                    var isSpOv = ov.overlay_id === "caption:sp_now_playing";
                    var isYtAmOv = ov.overlay_id === "caption:yt_now_playing" || (ov.overlay_id && ov.overlay_id.indexOf("yt_now_playing") !== -1);
                    var isYtOv = isVinylIconMode || isSpOv || isYtAmOv;
                    if (isYtOv && typeof $persistentStore !== "undefined") {
                        var rawYt = null;
                        // So ts giữa 2 key, lấy raw của bài MỚI NHẤT (không trộn nguồn khác).
                        var pickNewerRaw = function (keyA, keyB) {
                            var rA = $persistentStore.read(keyA);
                            var rB = $persistentStore.read(keyB);
                            if (!rA) return rB || null;
                            if (!rB) return rA || null;
                            var tsA = 0, tsB = 0;
                            try { tsA = Number(JSON.parse(rA).ts || 0); } catch (_) {}
                            try { tsB = Number(JSON.parse(rB).ts || 0); } catch (_) {}
                            return tsA >= tsB ? rA : rB;
                        };
                        if (isVinylIconMode) {
                            // Đĩa than = bài mới nhất bất kể nguồn (key latest giữ tên cũ).
                            rawYt = $persistentStore.read("tommm_yt_now_playing");
                        } else if (isSpOv) {
                            // Ô Spotify CHỈ đọc store Spotify (không để YouTube/AM lọt vào).
                            rawYt = $persistentStore.read("tommm_sp_now_playing");
                        } else {
                            // Ô YT / Apple Music: so ts giữa yt_only và am_only, KHÔNG đụng Spotify.
                            rawYt = pickNewerRaw("tommm_yt_only", "tommm_am_only");
                            if (!rawYt) {
                                // Fallback tương thích ngược: latest nếu không phải Spotify.
                                var fbLatest = $persistentStore.read("tommm_yt_now_playing");
                                if (fbLatest) {
                                    try {
                                        var fbObj = JSON.parse(fbLatest);
                                        if (fbObj && !(fbObj.platform === "spotify" || fbObj.spotifyId)) rawYt = fbLatest;
                                    } catch (_) {}
                                }
                            }
                        }
                        if (rawYt) {
                            var track = JSON.parse(rawYt);
                            if (track && track.title && (!track.ts || (Date.now() - track.ts) < 2700000)) {
                                var bgCols = Array.isArray(track.colors) && track.colors.length >= 2 ? track.colors.slice(0, 2) : ["#1E1B4B", "#4C1D95"];
                                if (!isVinylIconMode) {
                                    var isSpUp = !!(track.platform === "spotify" || track.spotifyId);
                                    var hasAmReady = !!(track.appleMusicUrl && track.appleMusicUrl.indexOf("music.apple.com") !== -1 && (track.appleMusicId || /[?&]i=\\d+|\\/song\\/\\d+/.test(track.appleMusicUrl)) && track.artworkUrl && String(track.artworkUrl).indexOf("mzstatic.com") !== -1);
                                    var needsUpgrade = !!((track.videoId || track.spotifyId || track.appleMusicId) && typeof $httpClient !== "undefined" && (track.schemaVer !== 11 || !track.previewUrl || (isSpUp ? !track.spotifyUrl : !hasAmReady)));
                                    if (needsUpgrade) {
                                        cachedTrackForUpgrade = track;
                                        pendingUpgradeOvs.push(ov);
                                    } else {
                                        replacedWith = applyNativeMusicOverlay(ov, track, bgCols);
                                        mutatedOvRef = ov;
                                        changed = true;
                                    }
                                } else {
                                    var displayTxt = formatTrackLabel(track.title, track.artist, 54);
                                    var safeVinylCols = (Array.isArray(bgCols) && bgCols.length >= 2 && /^#[0-9A-Fa-f]{6}$/.test(String(bgCols[0] || "")) && /^#[0-9A-Fa-f]{6}$/.test(String(bgCols[1] || "")))
                                        ? [String(bgCols[0]), String(bgCols[1])]
                                        : ["#0E0C12", "#4A3219"];
                                    var prevVinylMax = ov && ov.data && ov.data.max_lines;
                                    ov.overlay_id = "caption:music_now_playing";
                                    ov.alt_text = displayTxt;
                                    ov.data = {
                                        type: "static_content",
                                        text: displayTxt,
                                        text_color: "#FFFFFF",
                                        max_lines: (prevVinylMax && typeof prevVinylMax === "object")
                                            ? prevVinylMax
                                            : { "@type": "type.googleapis.com/google.protobuf.Int64Value", "value": "1" },
                                        background: {
                                            colors: safeVinylCols,
                                            image: { type: "image", data: "star_sign_background", source: "local" }
                                        },
                                        icon: isLocketSafeStaticUrl(track.artworkUrl)
                                            ? { type: "image", data: track.artworkUrl, source: "url" }
                                            : { type: "sf_symbol", data: "waveform" }
                                    };
                                    replacedWith = displayTxt;
                                    mutatedOvRef = ov;
                                    changed = true;
                                }
                            }
                        }
                    }
                    if (ov.overlay_id !== "caption:music" && ov.data && ov.data.type !== "music") {
                        var didSanitizeThis = false;
                        if (ov.data.background && ov.data.background.image && ov.data.background.image.source === "url" && !isLocketSafeStaticUrl(ov.data.background.image.data)) {
                            ov.data.background.image = {
                                type: "image",
                                data: "star_sign_background",
                                source: "local"
                            };
                            didSanitizeThis = true;
                        }
                        if (ov.data.icon && ov.data.icon.type === "image" && ov.data.icon.source === "url" && !isLocketSafeStaticUrl(ov.data.icon.data)) {
                            ov.data.icon = (ov.overlay_id && (ov.overlay_id.indexOf("music") !== -1 || ov.overlay_id.indexOf("vinyl") !== -1 || ov.overlay_id.indexOf("now_playing") !== -1))
                                ? { type: "sf_symbol", data: "waveform" }
                                : { type: "sf_symbol", data: "sparkles" };
                            didSanitizeThis = true;
                        }
                        if (didSanitizeThis) {
                            if (ov.overlay_id === "caption:sp_now_playing" || ov.overlay_id === "caption:yt_now_playing" || ov.overlay_id === "caption:yt_vinyl_spin") {
                                ov.overlay_id = "caption:music_now_playing";
                            }
                            if (ov.data.text && String(ov.data.text).length > 54) {
                                ov.data.text = String(ov.data.text).slice(0, 53).trim() + "…";
                                ov.alt_text = ov.data.text;
                            }
                            changed = true;
                            sanitizedStatic = true;
                            if (!mutatedOvRef) {
                                mutatedOvRef = ov;
                                replacedWith = String(ov.data.text || ov.overlay_id || "sanitized_static");
                            }
                        }
                    }
                }
            }
            var buildDonePayload = function (updatedBody) {
                var resObj = { body: updatedBody };
                if (req && req.headers && typeof req.headers === "object") {
                    var cleanHdrs = Object.assign({}, req.headers);
                    delete cleanHdrs["Content-Length"];
                    delete cleanHdrs["content-length"];
                    resObj.headers = cleanHdrs;
                }
                return resObj;
            };
            var finalizeBody = function () {
                var updatedBody = JSON.stringify(bodyObj);
                var doneRes = buildDonePayload(updatedBody);
                if (typeof $httpClient !== "undefined") {
                    var swapTimer = typeof setTimeout !== "undefined" ? setTimeout(function () { finishOnce(doneRes); }, 250) : null;
                    var extractHost = function (uStr) {
                        var hm = String(uStr || "").match(/^https?:\\/\\/([^\\/?#]+)/i);
                        return hm ? hm[1] : "";
                    };
                    var logData = {
                        urlPath: u.replace(/\\?.*$/, "").split("/").slice(-1)[0],
                        matched: true,
                        replacedWith: replacedWith,
                        overlayId: mutatedOvRef ? mutatedOvRef.overlay_id : "",
                        dataType: mutatedOvRef && mutatedOvRef.data ? mutatedOvRef.data.type : "",
                        hasPreview: !!(mutatedOvRef && mutatedOvRef.data && mutatedOvRef.data.payload && mutatedOvRef.data.payload.preview_url),
                        appleMusicUrl: (mutatedOvRef && mutatedOvRef.data && mutatedOvRef.data.payload && mutatedOvRef.data.payload.apple_music_url) || "",
                        appleMusicId: (mutatedOvRef && mutatedOvRef.data && mutatedOvRef.data.payload && mutatedOvRef.data.payload.apple_music_id) || "",
                        spotifyUrl: (mutatedOvRef && mutatedOvRef.data && mutatedOvRef.data.payload && mutatedOvRef.data.payload.spotify_url) || "",
                        hasSpotify: !!(mutatedOvRef && mutatedOvRef.data && mutatedOvRef.data.payload && mutatedOvRef.data.payload.spotify_url),
                        platform: (mutatedOvRef && mutatedOvRef.data && mutatedOvRef.data.payload && mutatedOvRef.data.payload.spotify_url) ? "spotify" : "apple_music",
                        iconHost: extractHost(mutatedOvRef && mutatedOvRef.data && mutatedOvRef.data.icon && mutatedOvRef.data.icon.data),
                        previewHost: extractHost(mutatedOvRef && mutatedOvRef.data && mutatedOvRef.data.payload && mutatedOvRef.data.payload.preview_url),
                        isrc: (mutatedOvRef && mutatedOvRef.data && mutatedOvRef.data.payload && mutatedOvRef.data.payload.isrc) || "",
                        sanitizedStatic: !!sanitizedStatic,
                        hasBgImage: !!(mutatedOvRef && mutatedOvRef.data && mutatedOvRef.data.background && mutatedOvRef.data.background.image),
                        iconType: (mutatedOvRef && mutatedOvRef.data && mutatedOvRef.data.icon && mutatedOvRef.data.icon.type) || ""
                    };
                    $httpClient.post({
                        url: WORKER_BASE + "/studio/music-schema-log",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(logData)
                    }, function () {
                        if (swapTimer && typeof clearTimeout !== "undefined") clearTimeout(swapTimer);
                        finishOnce(doneRes);
                    });
                    return;
                }
                finishOnce(doneRes);
            };
            if (pendingUpgradeOvs.length > 0 && cachedTrackForUpgrade) {
                var upgDone = false;
                var finishUpgrade = function (useTrack) {
                    if (upgDone) return;
                    upgDone = true;
                    var uCols = Array.isArray(useTrack.colors) && useTrack.colors.length >= 2 ? useTrack.colors.slice(0, 2) : ["#1E1B4B", "#4C1D95"];
                    for (var pi = 0; pi < pendingUpgradeOvs.length; pi++) {
                        replacedWith = applyNativeMusicOverlay(pendingUpgradeOvs[pi], useTrack, uCols);
                        mutatedOvRef = pendingUpgradeOvs[pi];
                    }
                    changed = true;
                    finalizeBody();
                };
                var enrichAndFinish = function (baseTrack) {
                    enrichTrackOnDevice(baseTrack, function (enriched) {
                        finishUpgrade(enriched || baseTrack);
                    }, 1500);
                };
                var isSpCached = !!(cachedTrackForUpgrade.platform === "spotify" || cachedTrackForUpgrade.spotifyId);
                var hasAmCachedReady = !!(cachedTrackForUpgrade.appleMusicUrl && cachedTrackForUpgrade.appleMusicUrl.indexOf("music.apple.com") !== -1 && (cachedTrackForUpgrade.appleMusicId || /[?&]i=\\d+|\\/song\\/\\d+/.test(cachedTrackForUpgrade.appleMusicUrl)) && cachedTrackForUpgrade.artworkUrl && String(cachedTrackForUpgrade.artworkUrl).indexOf("mzstatic.com") !== -1);
                if (cachedTrackForUpgrade.schemaVer === 11 && cachedTrackForUpgrade.previewUrl && (isSpCached ? cachedTrackForUpgrade.spotifyUrl : hasAmCachedReady)) {
                    finishUpgrade(cachedTrackForUpgrade);
                    return;
                }
                var upgTimer = typeof setTimeout !== "undefined" ? setTimeout(function () { enrichAndFinish(cachedTrackForUpgrade); }, 1800) : null;
                $httpClient.post({
                    url: WORKER_BASE + "/studio/yt-now-playing",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        videoId: cachedTrackForUpgrade.videoId || "",
                        spotifyId: cachedTrackForUpgrade.spotifyId || "",
                        appleId: cachedTrackForUpgrade.appleMusicId || "",
                        title: cachedTrackForUpgrade.title || "",
                        artist: cachedTrackForUpgrade.artist || ""
                    })
                }, function (err, resp, data) {
                    var picked = cachedTrackForUpgrade;
                    try {
                        if (!err && data) {
                            var parsed = JSON.parse(data);
                            if (parsed && parsed.ok && parsed.track && parsed.track.title) {
                                picked = parsed.track;
                                saveTrackStores(picked);
                            }
                        }
                    } catch (_) {}
                    if (upgTimer && typeof clearTimeout !== "undefined") clearTimeout(upgTimer);
                    enrichAndFinish(picked);
                });
                return;
            }
            if (changed) {
                finalizeBody();
                return;
            }
            if (hasNativeMusicLog) return;
        } catch (_) {}
        finishOnce({});
        return;
    }

    finishOnce({});
})();
`;
fs.writeFileSync(path.join(baseDir, 'js_tommm_yt_music.js'), ytMusicJs, 'utf8');

// =========================================================================
// 2. TÁCH RIÊNG SCRIPT 2: locket_gold.js (Nhẹ < 3KB - Kích hoạt Locket Gold & FilterPack)
// Chuẩn 100% cấu trúc RevenueCat đã kiểm chứng trên Locket iOS!
// =========================================================================
const locketGoldJs = `// Tommm Private - Locket Gold VIP + Filter Pack (RevenueCat)
// Tự động ghi nhớ đúng ngày người dùng kích hoạt lần đầu bằng $persistentStore!
var obj = JSON.parse($response.body || "{}");
var STORE_KEY = "tommm_locket_gold_first_date";
var PURCHASE_DATE = "2026-12-03T02:00:00Z";
if (typeof $persistentStore !== "undefined") {
    try { $persistentStore.write(PURCHASE_DATE, STORE_KEY); } catch (_) {}
}
var FAR_FUTURE = "9999-12-07T10:10:14Z";

function makeSub(displayName, amount, currency) {
    return {
        "auto_resume_date": null,
        "display_name": displayName,
        "is_sandbox": true,
        "ownership_type": "PURCHASED",
        "billing_issues_detected_at": null,
        "management_url": "https://apps.apple.com/account/subscriptions",
        "period_type": "normal",
        "price": { "amount": amount, "currency": currency },
        "expires_date": FAR_FUTURE,
        "grace_period_expires_date": null,
        "refunded_at": null,
        "unsubscribe_detected_at": null,
        "original_purchase_date": PURCHASE_DATE,
        "purchase_date": PURCHASE_DATE,
        "store": "app_store",
        "store_transaction_id": "2000001108724193"
    };
}

function makeEnt(prodId) {
    return {
        "grace_period_expires_date": null,
        "purchase_date": PURCHASE_DATE,
        "product_identifier": prodId,
        "expires_date": FAR_FUTURE
    };
}

obj.Attention = "Chào mừng Tommm đến với Locket Gold!";
obj.subscriber = obj.subscriber || {};
obj.subscriber.subscriptions = obj.subscriber.subscriptions || {};
obj.subscriber.entitlements = obj.subscriber.entitlements || {};

var goldProduct = "locket_1600_1y";
obj.subscriber.subscriptions[goldProduct] = makeSub(goldProduct, 399000, "VND");
obj.subscriber.entitlements["Gold"] = makeEnt(goldProduct);

var pack20Product = "com.locket.Locket.FilterPack_20Photos_500";
obj.subscriber.subscriptions[pack20Product] = makeSub(pack20Product, 0, "VND");
obj.subscriber.entitlements["effect_pack_20"] = makeEnt(pack20Product);

var reqUrl = (typeof $request !== "undefined" && $request && $request.url) ? $request.url : "";
var urlMatch = reqUrl.match(/\\/subscribers\\/([^/?#]+)/i);
var rawRcUid = (urlMatch && urlMatch[1]) || (obj.subscriber && obj.subscriber.original_app_user_id) || "";
var decodedRcUid = "";
try { decodedRcUid = decodeURIComponent(String(rawRcUid)); } catch (_) { decodedRcUid = String(rawRcUid); }
if (decodedRcUid && decodedRcUid.indexOf("RCAnonymousID") === -1 && typeof $persistentStore !== "undefined") {
    $persistentStore.write(decodedRcUid, "tommm_my_locket_uid");
}

$done({ body: JSON.stringify(obj) });
`;
fs.writeFileSync(path.join(baseDir, 'js_tommm_gold.js'), locketGoldJs, 'utf8');

// =========================================================================
// 3. TÁCH RIÊNG SCRIPT 3: js_tommm_badge.js (Smart Per-User Gold Badge - chỉ gắn đúng UID chủ máy)
// =========================================================================
const locketBadgeJs = `// Tommm Private - Per-User Smart Locket Gold Badge (myUid-Only, Anti-Poison + Recursive User Node Stamp)
function decodeBase64Url(str) {
    var b64 = String(str).replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    if (typeof atob === "function") {
        return atob(b64);
    }
    var chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
    var out = "";
    for (var i = 0; i < b64.length; i += 4) {
        var e1 = chars.indexOf(b64.charAt(i));
        var e2 = chars.indexOf(b64.charAt(i + 1));
        var e3 = chars.indexOf(b64.charAt(i + 2));
        var e4 = chars.indexOf(b64.charAt(i + 3));
        var c1 = (e1 << 2) | (e2 >> 4);
        var c2 = ((e2 & 15) << 4) | (e3 >> 2);
        var c3 = ((e3 & 3) << 6) | e4;
        out += String.fromCharCode(c1);
        if (e3 !== 64 && e3 !== -1) out += String.fromCharCode(c2);
        if (e4 !== 64 && e4 !== -1) out += String.fromCharCode(c3);
    }
    return out;
}

function readStore(key) {
    try { return (typeof $persistentStore !== "undefined" ? $persistentStore.read(key) : "") || ""; } catch (_) { return ""; }
}

function writeStore(val, key) {
    try { if (typeof $persistentStore !== "undefined") $persistentStore.write(String(val), key); } catch (_) {}
}

function resolveMyUid() {
    var uid = readStore("tommm_my_locket_uid");
    if (uid && uid.indexOf("RCAnonymousID") !== -1) uid = "";
    try {
        var hdrs = (typeof $request !== "undefined" && $request && $request.headers) ? $request.headers : null;
        if (hdrs) {
            var auth = hdrs["Authorization"] || hdrs["authorization"] || hdrs["X-Firebase-Auth"] || hdrs["x-firebase-auth"] || "";
            var m = String(auth).match(/(?:Bearer\\s+)?([^.\\s]+)\\.([^.\\s]+)\\.([^.\\s]+)/i);
            if (m && m[2]) {
                var jwt = JSON.parse(decodeBase64Url(m[2]));
                var jwtUid = jwt.user_id || jwt.sub || jwt.uid || "";
                if (jwtUid) {
                    uid = String(jwtUid);
                    writeStore(uid, "tommm_my_locket_uid");
                }
            }
        }
    } catch (_) {}
    return uid;
}

function isUserLikeNode(node) {
    if (!node || typeof node !== "object" || Array.isArray(node)) return false;
    return !!(node.uid || node.user_id || node.user_uid || node.username || node.first_name || typeof node.badge !== "undefined" || node.profile_picture_url);
}

function hasPrivateSelfFields(node) {
    return !!(node && (node.email || node.phone_number || typeof node.is_temp !== "undefined" || node.fcm_tokens));
}

function stampBadgesRecursive(node, myUid, isTurnedOff, isChangeProfile, state, depth) {
    if (!node || typeof node !== "object" || depth > 7) return;
    if (Array.isArray(node)) {
        for (var i = 0; i < node.length; i++) {
            stampBadgesRecursive(node[i], myUid, isTurnedOff, isChangeProfile, state, depth + 1);
        }
        return;
    }
    if (isUserLikeNode(node)) {
        var nodeUid = node.uid || node.user_id || node.user_uid || node.id || "";
        var isMine = false;
        if (isChangeProfile && (node.username || node.first_name || nodeUid || typeof node.badge !== "undefined")) {
            isMine = true;
        } else if (myUid && nodeUid && String(nodeUid) === String(myUid)) {
            isMine = true;
        } else if (hasPrivateSelfFields(node)) {
            isMine = true;
            if (nodeUid && !myUid) {
                myUid = String(nodeUid);
                writeStore(myUid, "tommm_my_locket_uid");
            }
        }
        if (isMine) {
            if (isTurnedOff) {
                node.badge = null;
                node.badge_tier = null;
                node.is_gold = false;
                node.has_gold = false;
                node.subscription_tier = null;
            } else {
                node.badge = "locket_gold";
                node.badge_tier = "gold";
                node.is_gold = true;
                node.has_gold = true;
                node.subscription_tier = "gold";
            }
            if (node.uid || node.first_name || node.username) {
                writeStore(JSON.stringify(node), "tommm_my_user_profile");
            }
            state.changed = true;
        }
    }
    for (var k in node) {
        if (Object.prototype.hasOwnProperty.call(node, k)) {
            var child = node[k];
            if (child && typeof child === "object") {
                stampBadgesRecursive(child, myUid, isTurnedOff, isChangeProfile, state, depth + 1);
            }
        }
    }
}

var myUid = resolveMyUid();
var reqUrl = (typeof $request !== "undefined" && $request && $request.url) ? String($request.url) : "";
var isChangeProfile = reqUrl.indexOf("changeProfileInfo") !== -1;

if (typeof $response === "undefined") {
    if (!isChangeProfile) {
        $done({});
    } else {
        var rawBody = (typeof $request !== "undefined" && $request && $request.body) ? String($request.body) : "";
        if (rawBody.indexOf("badge") === -1) {
            $done({});
        } else {
            var isTurningOff = /"(badge|show_badge|badge_enabled|badge_visible)"\\s*:\\s*(null|false|"")/i.test(rawBody);
            var isTurningOn = !isTurningOff;
            writeStore(isTurningOn ? "ON" : "OFF", "tommm_my_badge_state_v2");
            var badgeVal = isTurningOn ? "locket_gold" : null;
            var tierVal = isTurningOn ? "gold" : null;
            var cachedProfile = {};
            try { cachedProfile = JSON.parse(readStore("tommm_my_user_profile") || "{}") || {}; } catch (_) { cachedProfile = {}; }
            var mergedProfile = Object.assign({}, cachedProfile, {
                "uid": cachedProfile.uid || myUid || undefined,
                "badge": badgeVal,
                "badge_tier": tierVal,
                "is_gold": isTurningOn,
                "success": true
            });
            $done({
                response: {
                    status: 200,
                    headers: { "Content-Type": "application/json; charset=utf-8" },
                    body: JSON.stringify({
                        "data": mergedProfile,
                        "result": Object.assign({
                            "status": 200,
                            "badge": badgeVal,
                            "badge_tier": tierVal,
                            "is_gold": isTurningOn,
                            "success": true,
                            "data": mergedProfile
                        }, mergedProfile)
                    })
                }
            });
        }
    }
} else if (typeof $response !== "undefined") {
    var resStatus = Number($response.status || 200);
    var rawResStr = String($response.body || "");
    var shouldErrLog = resStatus >= 400 || (reqUrl.indexOf("Moment") !== -1 && rawResStr.indexOf("\\"error\\"") !== -1);
    var proceedBadge = function () {
        if (!rawResStr) {
            $done({});
            return;
        }
        var badgeState = readStore("tommm_my_badge_state_v2") || "ON";
        var isTurnedOff = badgeState === "OFF";
        try {
            var uObj = JSON.parse(rawResStr);
            var state = { changed: false };
            stampBadgesRecursive(uObj, myUid, isTurnedOff, isChangeProfile, state, 0);
            if (state.changed) {
                $done({ body: JSON.stringify(uObj) });
            } else {
                $done({});
            }
        } catch (_) {
            $done({});
        }
    };
    if (shouldErrLog && typeof $httpClient !== "undefined") {
        var logFinished = false;
        var finishLog = function () {
            if (logFinished) return;
            logFinished = true;
            proceedBadge();
        };
        var errTimer = typeof setTimeout !== "undefined" ? setTimeout(finishLog, 300) : null;
        try {
            $httpClient.post({
                url: "https://locket-tommm-studio.khoinguyennguyen85.workers.dev/studio/api-error-log",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    urlPath: reqUrl.replace(/([?&])(token|key)=[^&]*/gi, "$1$2=***").slice(0, 180),
                    status: resStatus,
                    bodyPreview: rawResStr.slice(0, 600)
                })
            }, function () {
                if (errTimer && typeof clearTimeout !== "undefined") clearTimeout(errTimer);
                finishLog();
            });
        } catch (_) {
            if (errTimer && typeof clearTimeout !== "undefined") clearTimeout(errTimer);
            finishLog();
        }
    } else {
        proceedBadge();
    }
} else {
    $done({});
}
`;
fs.writeFileSync(path.join(baseDir, 'js_tommm_badge.js'), locketBadgeJs, 'utf8');

// =========================================================================
// 4. TÁCH RIÊNG SCRIPT 4: js_tommm_rc.js (Firebase Remote Config - 360+ Captions, Thứ Ngày Đa Ngôn Ngữ, Video 60s, Rollcall & Filter)
// =========================================================================
const dvOverlays = JSON.parse(dvRc.overlay_items);
const vpsOverlays = JSON.parse(vpsRc.overlay_items);

const tommmExclusiveSection = {
    section: "👑 Tommm VIP Exclusive ✨",
    items: [
        { overlay_id: "caption:custom_tommm01", source: "remote", caption: { type: "static_content", text: "Welcome to Tommm's Locket ✨", max_lines: 1, text_color: "#0F172A", icon: { type: "emoji", data: "👑" }, background: { colors: ["#FDE047", "#F59E0B"] } } },
        { overlay_id: "caption:custom_tommm02", source: "remote", caption: { type: "static_content", text: "Tommm Gold Edition 💛", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "⚡" }, background: { colors: ["#1E3A8A", "#3B82F6"] } } },
        { overlay_id: "caption:custom_tommm03", source: "remote", caption: { type: "static_content", text: "Tommm đang rất chill 🎧", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🌙" }, background: { colors: ["#311042", "#8B5CF6"] } } },
        { overlay_id: "caption:custom_tommm04", source: "remote", caption: { type: "static_content", text: "KTX Vibe with Tommm 🏢", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "☕" }, background: { colors: ["#0F766E", "#14B8A6"] } } },
        { overlay_id: "caption:custom_tommm05", source: "remote", caption: { type: "static_content", text: "Gửi ngàn yêu thương từ Tommm 💌", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "💖" }, background: { colors: ["#EC4899", "#F43F5E"] } } },
        { overlay_id: "caption:custom_tommm06", source: "remote", caption: { type: "static_content", text: "Đẹp trai chuẩn Tommm 😎", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🔥" }, background: { colors: ["#EA580C", "#FACC15"] } } },
        { overlay_id: "caption:custom_tommm07", source: "remote", caption: { type: "static_content", text: "100% Private • By Tommm 🛡️", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🔒" }, background: { colors: ["#0F172A", "#334155"] } } }
    ]
};

const weekdayCaptionsSection = {
    section: "📅 Thứ Ngày Đa Ngôn Ngữ (VI • EN • ZH • TW • DE)",
    items: [
        { overlay_id: "caption:custom_dayvi2", source: "remote", caption: { type: "static_content", text: "THỨ HAI", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇻🇳" }, background: { colors: ["#0F172A", "#334155"] } } },
        { overlay_id: "caption:custom_dayvi3", source: "remote", caption: { type: "static_content", text: "THỨ BA", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇻🇳" }, background: { colors: ["#0F172A", "#334155"] } } },
        { overlay_id: "caption:custom_dayvi4", source: "remote", caption: { type: "static_content", text: "THỨ TƯ", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇻🇳" }, background: { colors: ["#0F172A", "#334155"] } } },
        { overlay_id: "caption:custom_dayvi5", source: "remote", caption: { type: "static_content", text: "THỨ NĂM", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇻🇳" }, background: { colors: ["#0F172A", "#334155"] } } },
        { overlay_id: "caption:custom_dayvi6", source: "remote", caption: { type: "static_content", text: "THỨ SÁU", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇻🇳" }, background: { colors: ["#0F172A", "#334155"] } } },
        { overlay_id: "caption:custom_dayvi7", source: "remote", caption: { type: "static_content", text: "THỨ BẢY", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇻🇳" }, background: { colors: ["#0F172A", "#334155"] } } },
        { overlay_id: "caption:custom_dayvi8", source: "remote", caption: { type: "static_content", text: "CHỦ NHẬT", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇻🇳" }, background: { colors: ["#991B1B", "#DC2626"] } } },
        { overlay_id: "caption:custom_dayen2", source: "remote", caption: { type: "static_content", text: "MONDAY", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇬🇧" }, background: { colors: ["#1E3A8A", "#2563EB"] } } },
        { overlay_id: "caption:custom_dayen3", source: "remote", caption: { type: "static_content", text: "TUESDAY", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇬🇧" }, background: { colors: ["#1E3A8A", "#2563EB"] } } },
        { overlay_id: "caption:custom_dayen4", source: "remote", caption: { type: "static_content", text: "WEDNESDAY", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇬🇧" }, background: { colors: ["#1E3A8A", "#2563EB"] } } },
        { overlay_id: "caption:custom_dayen5", source: "remote", caption: { type: "static_content", text: "THURSDAY", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇬🇧" }, background: { colors: ["#1E3A8A", "#2563EB"] } } },
        { overlay_id: "caption:custom_dayen6", source: "remote", caption: { type: "static_content", text: "FRIDAY", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇬🇧" }, background: { colors: ["#1E3A8A", "#2563EB"] } } },
        { overlay_id: "caption:custom_dayen7", source: "remote", caption: { type: "static_content", text: "SATURDAY", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇬🇧" }, background: { colors: ["#1E3A8A", "#2563EB"] } } },
        { overlay_id: "caption:custom_dayen8", source: "remote", caption: { type: "static_content", text: "SUNDAY", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇬🇧" }, background: { colors: ["#BE123C", "#F43F5E"] } } },
        { overlay_id: "caption:custom_dayzh2", source: "remote", caption: { type: "static_content", text: "星期一 • 禮拜一", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇹🇼" }, background: { colors: ["#7C2D12", "#EA580C"] } } },
        { overlay_id: "caption:custom_dayzh3", source: "remote", caption: { type: "static_content", text: "星期二 • 禮拜二", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇹🇼" }, background: { colors: ["#7C2D12", "#EA580C"] } } },
        { overlay_id: "caption:custom_dayzh4", source: "remote", caption: { type: "static_content", text: "星期三 • 禮拜三", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇹🇼" }, background: { colors: ["#7C2D12", "#EA580C"] } } },
        { overlay_id: "caption:custom_dayzh5", source: "remote", caption: { type: "static_content", text: "星期四 • 禮拜四", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇹🇼" }, background: { colors: ["#7C2D12", "#EA580C"] } } },
        { overlay_id: "caption:custom_dayzh6", source: "remote", caption: { type: "static_content", text: "星期五 • 禮拜五", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇹🇼" }, background: { colors: ["#7C2D12", "#EA580C"] } } },
        { overlay_id: "caption:custom_dayzh7", source: "remote", caption: { type: "static_content", text: "星期六 • 禮拜六", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇹🇼" }, background: { colors: ["#7C2D12", "#EA580C"] } } },
        { overlay_id: "caption:custom_dayzh8", source: "remote", caption: { type: "static_content", text: "星期日 • 禮拜天", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇹🇼" }, background: { colors: ["#991B1B", "#EF4444"] } } },
        { overlay_id: "caption:custom_dayde2", source: "remote", caption: { type: "static_content", text: "MONTAG", max_lines: 1, text_color: "#0F172A", icon: { type: "emoji", data: "🇩🇪" }, background: { colors: ["#FACC15", "#F59E0B"] } } },
        { overlay_id: "caption:custom_dayde3", source: "remote", caption: { type: "static_content", text: "DIENSTAG", max_lines: 1, text_color: "#0F172A", icon: { type: "emoji", data: "🇩🇪" }, background: { colors: ["#FACC15", "#F59E0B"] } } },
        { overlay_id: "caption:custom_dayde4", source: "remote", caption: { type: "static_content", text: "MITTWOCH", max_lines: 1, text_color: "#0F172A", icon: { type: "emoji", data: "🇩🇪" }, background: { colors: ["#FACC15", "#F59E0B"] } } },
        { overlay_id: "caption:custom_dayde5", source: "remote", caption: { type: "static_content", text: "DONNERSTAG", max_lines: 1, text_color: "#0F172A", icon: { type: "emoji", data: "🇩🇪" }, background: { colors: ["#FACC15", "#F59E0B"] } } },
        { overlay_id: "caption:custom_dayde6", source: "remote", caption: { type: "static_content", text: "FREITAG", max_lines: 1, text_color: "#0F172A", icon: { type: "emoji", data: "🇩🇪" }, background: { colors: ["#FACC15", "#F59E0B"] } } },
        { overlay_id: "caption:custom_dayde7", source: "remote", caption: { type: "static_content", text: "SAMSTAG", max_lines: 1, text_color: "#0F172A", icon: { type: "emoji", data: "🇩🇪" }, background: { colors: ["#FACC15", "#F59E0B"] } } },
        { overlay_id: "caption:custom_dayde8", source: "remote", caption: { type: "static_content", text: "SONNTAG", max_lines: 1, text_color: "#FFFFFF", icon: { type: "emoji", data: "🇩🇪" }, background: { colors: ["#B91C1C", "#F59E0B"] } } }
    ]
};

const existingTexts = new Set();
for (const sec of dvOverlays) {
    if (sec.section.includes("Duy Vinh")) sec.section = "🎨 Decorative VIP ✨";
    for (const item of (sec.items || [])) {
        if (item.caption && item.caption.text) {
            item.caption.text = item.caption.text.replace(/duyvinh09|duyvinh\.09|duyvinh|tommm09|tommm1207/gi, "Tommm");
            existingTexts.add(item.caption.text.trim().toLowerCase());
        }
        if (item.overlay_id) existingTexts.add(item.overlay_id);
    }
}
for (const sec of vpsOverlays) {
    if (sec.section === "General" || sec.section === "Decorative") continue;
    const uniqueItems = [];
    for (const item of (sec.items || [])) {
        const txt = (item.caption && item.caption.text) ? item.caption.text.trim().toLowerCase() : "";
        if (txt && !existingTexts.has(txt) && !existingTexts.has(item.overlay_id)) {
            uniqueItems.push(item);
            existingTexts.add(txt);
            existingTexts.add(item.overlay_id);
        }
    }
    if (uniqueItems.length > 0) dvOverlays.push({ section: "🎨 " + sec.section, items: uniqueItems });
}
// Bỏ mục Tommm VIP Exclusive, chỉ giữ mục Thứ Ngày Đa Ngôn Ngữ + toàn bộ bộ Caption sạch (đã đổi sang tommm1207)
// Tách riêng các bộ Caption thêm (custom sections) để MERGE thông minh với các Caption ngày lễ mới chính chủ của Locket!
let cloudArchivedItems = [];
const cloudArchivePath = path.join(dataDir, 'archived_official_captions.json');
if (fs.existsSync(cloudArchivePath)) {
    try {
        const parsed = JSON.parse(fs.readFileSync(cloudArchivePath, 'utf8'));
        if (Array.isArray(parsed)) cloudArchivedItems = parsed;
    } catch (_) {}
}
const cloudArchiveSection = cloudArchivedItems.length > 0
    ? [{ section: "✨ Kho Caption Lễ Locket (Cloud)", items: cloudArchivedItems }]
    : [];
const ANIM_BASE = `${ghRawBase}/assets/captions_anim`;
const animatedCaptionsSection = {
    section: "✨ Caption Động (Animated) ❄️",
    items: [
        { overlay_id: "caption:anim_xinchao_muadong", source: "remote", caption: { type: "static_content", text: "Xin Chào Mùa Đông ❄️", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "snowflake" }, background: { colors: ["#0F3D7A", "#2E90FA"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_emy_muadong", source: "remote", caption: { type: "static_content", text: "Em Yêu Mùa Đông ❄️", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "snowflake" }, background: { colors: ["#0F3D7A", "#2E90FA"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_dong_nho_anh", source: "remote", caption: { type: "static_content", text: "Đông Nhớ Anh ❄️", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "snowflake" }, background: { colors: ["#0F3D7A", "#2E90FA"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_lanh_ve_lo", source: "remote", caption: { type: "static_content", text: "Lạnh Vê Lờ ❄️", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "cloud.snow.fill" }, background: { colors: ["#0F3D7A", "#2E90FA"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_lanh_the_nho", source: "remote", caption: { type: "static_content", text: "Lạnh Thế Nhờ ❄️", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "cloud.snow.fill" }, background: { colors: ["#0F3D7A", "#2E90FA"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_dong_nho_em", source: "remote", caption: { type: "static_content", text: "Đông Nhớ Em ❄️", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "snowflake" }, background: { colors: ["#2A1459", "#7C3AED"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_mua_nhan_ma", source: "remote", caption: { type: "static_content", text: "Mùa Nhân Mã", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "wand.and.sparkles" }, background: { colors: ["#2A1459", "#7C3AED"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_yeuthuong_dongday", source: "remote", caption: { type: "static_content", text: "Yêu thương đong đầy", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "heart.fill" }, background: { colors: ["#9D174D", "#F472B6"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_day_qua_yeu", source: "remote", caption: { type: "static_content", text: "Đây Quá Yêu", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "heart.fill" }, background: { colors: ["#9D174D", "#F472B6"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_tinh_yeu_la_gi", source: "remote", caption: { type: "static_content", text: "Tình yêu là gì", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "questionmark.circle.fill" }, background: { colors: ["#9D174D", "#F472B6"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_top1_locket", source: "remote", caption: { type: "static_content", text: "Top 1 Locket", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "flame.fill" }, background: { colors: ["#7F1D1D", "#EF4444"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_duong_de_tho", source: "remote", caption: { type: "static_content", text: "Đường Dễ Thở", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "sparkles" }, background: { colors: ["#7F1D1D", "#EF4444"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_xa_kho_tinh", source: "remote", caption: { type: "static_content", text: "Xa Khó Tính", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "flame.fill" }, background: { colors: ["#7F1D1D", "#EF4444"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_tommm_gold_vip", source: "remote", caption: { type: "static_content", text: "Tommm Gold VIP", max_lines: 1, text_color: "#FEF08A", icon: { type: "sf_symbol", data: "crown.fill" }, background: { colors: ["#291C06", "#B45309"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_dem_khong_ngu", source: "remote", caption: { type: "static_content", text: "Đêm Không Ngủ", max_lines: 1, text_color: "#22D3EE", icon: { type: "sf_symbol", data: "headphones" }, background: { colors: ["#0F172A", "#6D28D9"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_xuan_ve_roi", source: "remote", caption: { type: "static_content", text: "Xuân Về Rồi", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "sparkles" }, background: { colors: ["#831843", "#F9A8D4"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:anim_quay_het_minh", source: "remote", caption: { type: "static_content", text: "Quẩy Hết Mình", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "flame.fill" }, background: { colors: ["#090D26", "#312E81"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
    ],
};
const musicCaptionsSection = {
    section: "🎵 Phát Nhạc & Mood 🎧",
    items: [
        { overlay_id: "caption:music_vinyl_chill", source: "remote", caption: { type: "static_content", text: "Nhạc chill tâm trạng", max_lines: 1, text_color: "#FEF08A", icon: { type: "sf_symbol", data: "headphones" }, background: { colors: ["#0E0C12", "#4A3219"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:music_vinyl_late_night", source: "remote", caption: { type: "static_content", text: "Nhạc khuya tâm trạng", max_lines: 1, text_color: "#FFE4E6", icon: { type: "sf_symbol", data: "moon.stars.fill" }, background: { colors: ["#2D0A1B", "#9D174D"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:music_vinyl_mood", source: "remote", caption: { type: "static_content", text: "Thả trôi theo giai điệu", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "music.quarternote.3" }, background: { colors: ["#0E0C12", "#4A3219"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:music_now_playing", source: "remote", caption: { type: "static_content", text: "Đang nghe nhạc", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "music.note" }, background: { colors: ["#0A1F14", "#14532D"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:music_chill_vibes", source: "remote", caption: { type: "static_content", text: "Now Playing • Chill", max_lines: 1, text_color: "#86EFAC", icon: { type: "sf_symbol", data: "headphones" }, background: { colors: ["#0A1F14", "#14532D"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:music_replay_all_day", source: "remote", caption: { type: "static_content", text: "Replay bài này cả ngày", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "repeat" }, background: { colors: ["#0A1F14", "#14532D"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:music_het_buon", source: "remote", caption: { type: "static_content", text: "Nhạc lên là hết buồn", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "sparkles" }, background: { colors: ["#4C0519", "#BE123C"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:music_gu_dinh_cao", source: "remote", caption: { type: "static_content", text: "Gu âm nhạc đỉnh cao", max_lines: 1, text_color: "#FFE4E6", icon: { type: "sf_symbol", data: "flame.fill" }, background: { colors: ["#4C0519", "#BE123C"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:music_gui_bai_hat", source: "remote", caption: { type: "static_content", text: "Gửi bạn một bài hát", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "envelope.fill" }, background: { colors: ["#4C0519", "#BE123C"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:music_lofi_khuya", source: "remote", caption: { type: "static_content", text: "Lofi đêm khuya", max_lines: 1, text_color: "#E0E7FF", icon: { type: "sf_symbol", data: "moon.stars.fill" }, background: { colors: ["#1E1B4B", "#5B21B6"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:music_vibe_hom_nay", source: "remote", caption: { type: "static_content", text: "Vibe hôm nay", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "music.note.list" }, background: { colors: ["#1E1B4B", "#5B21B6"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:music_doi_em", source: "remote", caption: { type: "static_content", text: "Một chút nhạc cho đời êm", max_lines: 1, text_color: "#C4B5FD", icon: { type: "sf_symbol", data: "pianokeys" }, background: { colors: ["#1E1B4B", "#5B21B6"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:music_bat_nhac_chill", source: "remote", caption: { type: "static_content", text: "Bật nhạc lên chill thôi", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "radio.fill" }, background: { colors: ["#0A1F14", "#14532D"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
    ],
};
const lifestyleCaptionsSection = {
    section: "✨ Đời Sống & Tâm Trạng 🤍",
    items: [
        { overlay_id: "caption:life_nang_luong", source: "remote", caption: { type: "static_content", text: "Nạp đầy năng lượng", max_lines: 1, text_color: "#FEF3C7", icon: { type: "sf_symbol", data: "bolt.fill" }, background: { colors: ["#78350F", "#D97706"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:life_dem_mat", source: "remote", caption: { type: "static_content", text: "Đêm nay mát trời ghê", max_lines: 1, text_color: "#DBEAFE", icon: { type: "sf_symbol", data: "cloud.moon.fill" }, background: { colors: ["#0F172A", "#2563EB"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:life_nang_dep", source: "remote", caption: { type: "static_content", text: "Hôm nay trời nắng đẹp", max_lines: 1, text_color: "#FEF3C7", icon: { type: "sf_symbol", data: "sun.max.fill" }, background: { colors: ["#9A3412", "#EA580C"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:life_ca_phe", source: "remote", caption: { type: "static_content", text: "Đi cà phê chill thôi", max_lines: 1, text_color: "#FDE68A", icon: { type: "sf_symbol", data: "cup.and.saucer.fill" }, background: { colors: ["#451A03", "#92400E"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:life_tu_suong", source: "remote", caption: { type: "static_content", text: "Lưu giữ khoảnh khắc", max_lines: 1, text_color: "#FFFFFF", icon: { type: "sf_symbol", data: "camera.fill" }, background: { colors: ["#1E293B", "#475569"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:life_xem_phim", source: "remote", caption: { type: "static_content", text: "Đang cày phim hay", max_lines: 1, text_color: "#E0E7FF", icon: { type: "sf_symbol", data: "movieclapper.fill" }, background: { colors: ["#312E81", "#6366F1"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:life_choi_game", source: "remote", caption: { type: "static_content", text: "Đang combat căng thẳng", max_lines: 1, text_color: "#D1FAE5", icon: { type: "sf_symbol", data: "gamecontroller.fill" }, background: { colors: ["#064E3B", "#10B981"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:life_sen_boss", source: "remote", caption: { type: "static_content", text: "Khoảnh khắc cùng boss", max_lines: 1, text_color: "#FFE4E6", icon: { type: "sf_symbol", data: "pawprint.fill" }, background: { colors: ["#831843", "#F43F5E"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:life_di_ngu", source: "remote", caption: { type: "static_content", text: "Buồn ngủ lắm rồi", max_lines: 1, text_color: "#E0E7FF", icon: { type: "sf_symbol", data: "moon.zzz.fill" }, background: { colors: ["#1E1B4B", "#4338CA"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:life_dang_hong", source: "remote", caption: { type: "static_content", text: "Đang hóng biến căng", max_lines: 1, text_color: "#F8FAFC", icon: { type: "sf_symbol", data: "eye.fill" }, background: { colors: ["#334155", "#0F172A"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:life_sinh_nhat", source: "remote", caption: { type: "static_content", text: "Happy Birthday", max_lines: 1, text_color: "#FCE7F3", icon: { type: "sf_symbol", data: "birthday.cake.fill" }, background: { colors: ["#9D174D", "#EC4899"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
        { overlay_id: "caption:life_het_pin", source: "remote", caption: { type: "static_content", text: "Sắp sập nguồn rồi", max_lines: 1, text_color: "#FEE2E2", icon: { type: "sf_symbol", data: "battery.0percent" }, background: { colors: ["#7F1D1D", "#B91C1C"], image: { type: "image", data: "star_sign_background", source: "local" } } } },
    ],
};
let nmsCapIdx = 0;
function makeVideoCapSec(title, specs) {
    const out = [];
    for (const [emoji, text, c0, c1, tc] of specs) {
        const key = text.trim().toLowerCase();
        if (existingTexts.has(key)) continue;
        existingTexts.add(key);
        nmsCapIdx++;
        out.push({
            overlay_id: `caption:custom_vid_${nmsCapIdx}`,
            source: "remote",
            caption: {
                type: "static_content",
                text,
                max_lines: 1,
                text_color: tc || "#FFFFFF",
                icon: { type: "emoji", data: emoji },
                background: { colors: [c0, c1] }
            }
        });
    }
    return { section: title, items: out };
}
const videoExtraSections = [
    makeVideoCapSec("💘 Thả Thính & Flex Người Yêu Gen Z", [
        ["💍", "Em là ngoại lệ duy nhất 💍", "#78350F", "#B45309"],
        ["🥹", "Người yêu bảo không được xỉu", "#831843", "#BE185D"],
        ["📞", "Đang bận iu nhau, đừng ai gọi", "#9D174D", "#EC4899"],
        ["🥣", "Đi ăn với người thương 🥣🧡", "#7C2D12", "#EA580C"],
        ["🥺", "Nhìn ảnh này là thấy nhớ rồi đó", "#1E3A8A", "#3B82F6"],
        ["🧋", "Trà sữa có trân châu, anh có em", "#365314", "#65A30D"],
        ["💘", "Chốt đơn trái tim này chưa?", "#9F1239", "#F43F5E"],
        ["✨", "Góc nghiêng thần thánh gửi cậu", "#312E81", "#6366F1"],
        ["🎀", "Em bé hôm nay ngoan lắm luôn", "#831843", "#F472B6"],
        ["☕", "Say cà phê không bằng say em", "#451A03", "#92400E"],
        ["🧡", "Đánh dấu chủ quyền nhẹ 🚩", "#7C2D12", "#C2410C"],
        ["💯", "Tình yêu 10 điểm không có nhưng", "#7F1D1D", "#DC2626"],
        ["⚡", "Cần nạp vitamin người yêu gấp", "#4C1D95", "#8B5CF6"],
        ["💌", "Gửi một chiếc ảnh xinh cho người ấy", "#881337", "#E11D48"],
        ["🍕", "Anh ơi em đói, dẫn em đi ăn đi", "#9A3412", "#F59E0B"],
        ["😜", "Độc thân vui tính, ai thích thì nhích", "#065F46", "#10B981"],
        ["📱", "Ngắm em đi đừng ngắm điện thoại", "#581C87", "#A855F7"],
        ["🔥", "Nhớ người yêu phát điên mất", "#991B1B", "#EF4444"],
        ["💍", "Chỉ yêu mình em thôi nha", "#713F12", "#CA8A04"],
        ["🥣", "Vợ gọi về ăn cơm không được từ chối", "#3F6212", "#84CC16"],
        ["🫶", "Mai đẹt ti ni của đời em 💖", "#831843", "#DB2777"],
        ["🥺", "Bắt đền người ta đó nha", "#3730A3", "#6366F1"],
        ["🌹", "Yêu em 3000 lần 🌹✨", "#881337", "#BE123C"],
        ["💋", "Hôn một cái nà em iu 💋", "#9D174D", "#E11D48"],
        ["🏆", "Người yêu tuyệt vời nhất quả đất", "#713F12", "#D97706"],
        ["👀", "Nhìn thấy em là thấy hạnh phúc", "#4C1D95", "#9333EA"],
        ["🔒", "Trái tim này thuộc về em 🧡", "#9A3412", "#EA580C"],
        ["✈️", "Đi đâu cũng nhớ em ✈️💌", "#1E3A8A", "#0284C7"],
        ["💎", "Cục cưng số một trong lòng anh", "#0F766E", "#14B8A6"],
        ["💒", "Cưới em ngay và luôn 💒", "#701A75", "#D946EF"]
    ]),
    makeVideoCapSec("😜 Hài Hước, Vô Tri & Tấu Hài Gen Z", [
        ["🌀", "Não đang loading 99%... 🌀", "#1E293B", "#475569"],
        ["😜", "Đẹp nhưng hơi khùng một xíu", "#7C2D12", "#D97706"],
        ["🍷", "Nghèo nhưng không bao giờ thiếu tự tin", "#312E81", "#4F46E5"],
        ["🫡", "Hôm nay tui xin phép vô tri 🫡", "#14532D", "#16A34A"],
        ["😴", "Mắt nhắm mắt mở vẫn phải chụp", "#1E3A8A", "#2563EB"],
        ["🤑", "Sắp giàu rồi, thiếu mỗi tiền thôi", "#065F46", "#059669"],
        ["📚", "Đi học là phụ, chụp Locket là chính", "#0F766E", "#0D9488"],
        ["💅", "Ủa alo, ai mượn đẹp dữ vậy? 💅", "#701A75", "#A21CAF"],
        ["🪫", "Pin điện thoại 1%, pin xã hội 0%", "#450A0A", "#991B1B"],
        ["🛏️", "Ngủ nướng là một bộ môn nghệ thuật", "#1E1B4B", "#4338CA"],
        ["🍗", "Đang diet nhưng thấy đồ ăn ngon quá", "#78350F", "#B45309"],
        ["💁‍♀️", "Tóc đẹp, mặt xinh, mỗi tội ví mỏng", "#581C87", "#7E22CE"],
        ["😤", "Hơi quạu nhưng cho trà sữa là hết", "#7C2D12", "#C2410C"],
        ["📸", "Chụp đại một tấm mà vẫn cuốn", "#0F172A", "#334155"],
        ["🍜", "Đời cho gì thì ăn nấy, trừ hành", "#365314", "#4D7C0F"],
        ["⏳", "Chủ nhật sao trôi nhanh như một cơn gió", "#1E3A8A", "#1D4ED8"],
        ["💤", "Tình trạng hiện tại: Thèm ngủ", "#0F172A", "#1E40AF"],
        ["😁", "Cười lên cho đời bớt vô tri 😁", "#713F12", "#A16207"]
    ]),
    makeVideoCapSec("🔥 Đỉnh Nóc Kịch Trần & Trend Quốc Dân", [
        ["🚀", "Đỉnh nóc, kịch trần, bay phấp phới", "#831843", "#C026D3"],
        ["🔮", "Đúng nhận, sai cãi 🔮🍉", "#4C1D95", "#7C3AED"],
        ["🥭", "Mãi mận, mãi keo 🥭", "#713F12", "#CA8A04"],
        ["🧋", "Keo lì, tái châu 🧋", "#365314", "#65A30D"],
        ["💅", "Slay quá! 💅✨", "#581C87", "#9333EA"],
        ["🙏", "Xin vía", "#78350F", "#D97706"],
        ["🫶", "Mai đẹt ti ni 💖", "#9D174D", "#EC4899"],
        ["🎉", "Bất ngờ chưa bà già? 😨", "#701A75", "#C026D3"],
        ["🍦", "Bing chilling 🍦", "#1E3A8A", "#38BDF8"],
        ["⛰️", "À lôi ⛰️", "#064E3B", "#10B981"],
        ["🥣", "Lần đầu tiên trái thanh long có trong mì tôm", "#881337", "#E11D48"],
        ["🍚", "Cơm nước gì chưa người đẹp", "#7C2D12", "#EA580C"],
        ["🐐", "Cái loại trốc tru 🐐💨", "#1E3A8A", "#0EA5E9"],
        ["🚨", "Ní ơi, cứu ní! SOS 🧯", "#7F1D1D", "#DC2626"],
        ["🎶", "Gwenchana ding ding ding", "#334155", "#64748B"],
        ["😒", "Hay ra dẻ quá à! 🤢", "#831843", "#BE185D"],
        ["🖐️", "Thân chưa mà giỡn? 🤨", "#713F12", "#B45309"],
        ["🤡", "Ăn nói xà lơ quá chừng 🤡", "#4C1D95", "#6D28D9"],
        ["🌿", "Đúng còn đúng cái nịt 🌿", "#14532D", "#15803D"],
        ["⛰️", "À lôi, noọng ơi à lôi ⛰️", "#065F46", "#059669"],
        ["🍜", "Thanh long trong mì tôm", "#9F1239", "#F43F5E"],
        ["🥭", "Mãi mận, mãi keo, mãi mọi người", "#854D0E", "#EAB308"],
        ["💅", "Tôi tưởng ai cũng có chứ?", "#3730A3", "#4F46E5"],
        ["🙅‍♀️", "Hông bé ơi! 🍪", "#7C2D12", "#D97706"],
        ["💢", "Tao thấy mà tao tức á! 😡", "#991B1B", "#EF4444"],
        ["🍦", "Bing chilling mát lạnh ❄️", "#0369A1", "#0EA5E9"],
        ["🎯", "Không trượt phát nào 🎯", "#065F46", "#10B981"],
        ["😱", "Á đù ghê chưa 😱✨", "#9A3412", "#F97316"],
        ["❓", "Ủa em làm sao zợ? 🤷‍♀️", "#581C87", "#9333EA"],
        ["🕶️", "Cũng ra gì và này nọ đấy", "#111827", "#374151"]
    ]),
    makeVideoCapSec("🌸 4 Mùa: Xuân - Hạ - Thu - Đông & Thời Tiết", [
        ["🌸", "Mùa xuân hoa nở dịu dàng", "#831843", "#F472B6"],
        ["🏮", "Tết đến xuân về rộn ràng", "#7F1D1D", "#DC2626"],
        ["🌸", "Hoa đào nở đón tết sang", "#9D174D", "#EC4899"],
        ["🌱", "Mưa xuân lất phất đầu năm", "#0F766E", "#2DD4BF"],
        ["🧧", "Vạn sự như ý phát tài 💰", "#78350F", "#D97706"],
        ["☀️", "Mùa hè rực rỡ nắng vàng", "#854D0E", "#EAB308"],
        ["🌊", "Vitamin Sea đi biển thôi 🌊", "#0369A1", "#0EA5E9"],
        ["🍉", "Trốn nóng ngày hè oi ả 🍉", "#065F46", "#10B981"],
        ["🍨", "Kem lạnh xua tan oi bức", "#1E3A8A", "#38BDF8"],
        ["🌅", "Hoàng hôn mùa hạ rực rỡ", "#9A3412", "#F97316"],
        ["🍂", "Mùa thu lá bay lãng mạn", "#713F12", "#B45309"],
        ["🌼", "Thu Hà Nội hương hoa sữa", "#3F6212", "#84CC16"],
        ["🍁", "Gió thu se lạnh qua từng phố", "#7C2D12", "#C2410C"],
        ["☕", "Cà phê ấm ngày thu vắng", "#451A03", "#78350F"],
        ["🌕", "Trăng tròn thu rằm tỏa sáng", "#854D0E", "#CA8A04"],
        ["❄️", "Mùa đông lạnh giá đắp chăn", "#1E3A8A", "#2563EB"],
        ["🎄", "Giáng sinh an lành ấm áp", "#14532D", "#15803D"],
        ["☃️", "Tuyết rơi trắng xóa bầu trời", "#1E293B", "#475569"],
        ["🫂", "Cần một cái ôm mùa đông", "#831843", "#BE185D"],
        ["🍲", "Nồi lẩu ấm cúng đêm đông", "#991B1B", "#DC2626"],
        ["🌧️", "Hôm nay trời đổ cơn mưa", "#1E293B", "#334155"],
        ["🌈", "Cầu vồng sau cơn mưa tan", "#0F766E", "#14B8A6"],
        ["☀️", "Nắng sớm mai ngập tràn phòng", "#854D0E", "#D97706"],
        ["👽", "Về kể không ai tin 🛸", "#1E293B", "#475569"]
    ]),
    makeVideoCapSec("🎬 Tuyệt Đối Điện Ảnh & Deep Vibe", [
        ["🎬", "Tuyệt đối điện ảnh 🎬", "#0F172A", "#334155"],
        ["🖼️", "Nếu cả đời không rực rỡ thì sao", "#451A03", "#78350F"],
        ["🍷", "Cổ điển, tôn trọng 🍷", "#111827", "#374151"],
        ["🎨", "Khá niche 🎨", "#1E293B", "#475569"],
        ["💡", "Thế mà lại hay ho phết ☕", "#451A03", "#92400E"],
        ["🎧", "Hướng nội hết phần đời còn lại", "#1E3A8A", "#1D4ED8"],
        ["✨", "Suy nghĩ tích cực, đời bớt tiêu cực", "#064E3B", "#059669"],
        ["👀", "Có nhiều cái chưa muốn nói đâu", "#4C1D95", "#6D28D9"]
    ]),
    makeVideoCapSec("💼 Deadline & Đi Làm Công Ty", [
        ["🎯", "Nhiệm vụ hệ thống 🎯", "#1E293B", "#334155"],
        ["🏢", "Đi làm công ty không, em xin chào thua", "#1E3A8A", "#2563EB"],
        ["🔥", "+1 máy bị deadline dí sát nút", "#7C2D12", "#EA580C"],
        ["💳", "Đọc số tài khoản đi 💳", "#365314", "#4D7C0F"],
        ["🌿", "Còn cái nịt 🌿", "#14532D", "#16A34A"],
        ["🎙️", "Dịch cabin 🎙️", "#312E81", "#4F46E5"],
        ["⚠️", "Cảnh báo có hát 🎤", "#78350F", "#B45309"],
        ["🫠", "Tôi là nạn nhân của tư bản", "#1E293B", "#475569"],
        ["🛡️", "Giảm sức mạnh con tướng này ngay", "#451A03", "#92400E"],
        ["🆘", "Hết tiền rồi cứu với mẹ ơi", "#9A3412", "#EA580C"],
        ["😴", "Thứ 2 là ngày đầu tuần mệt xỉu", "#1E3A8A", "#1E40AF"],
        ["⏰", "Sắp được tan làm về nhà rồi", "#065F46", "#10B981"],
        ["☕", "Uống cốc cà phê lấy lại linh hồn", "#451A03", "#78350F"],
        ["🙏", "Xin sếp cho em nghỉ phép", "#713F12", "#A16207"]
    ]),
    makeVideoCapSec("😏 Cà Khịa & Hay Ra Dẻ", [
        ["❓", "Ai hỏi?", "#1E293B", "#334155"],
        ["💅", "Ai mượn? 💅", "#831843", "#BE185D"],
        ["🚪", "Ai sợ thì đi về 🚪", "#312E81", "#4338CA"],
        ["🙄", "Làm quá nó ô dề 🙏", "#713F12", "#CA8A04"],
        ["😱", "Mắc cỡ quá hai ơi! 😱", "#065F46", "#059669"],
        ["🪭", "Thua Gia Cát Lượng đúng cây quạt", "#3730A3", "#6366F1"],
        ["🫠", "Bạn nói thế thì tôi chịu 🫠", "#111827", "#374151"],
        ["👀", "Ê, ý là... 👀", "#065F46", "#10B981"],
        ["👉", "Không ấy thì mình... 🤫", "#1E3A8A", "#3B82F6"]
    ]),
    makeVideoCapSec("🧯 Cứu Ní & Kiếp Nạn Thứ 82", [
        ["🚑", "Ét ô ét! ✨", "#881337", "#E11D48"],
        ["🚑", "Cứu được thì cứu 🚑", "#7C2D12", "#EA580C"],
        ["🕯️", "Kiếp nạn thứ 82 🙏", "#713F12", "#CA8A04"],
        ["🎟️", "Bốc trúng sít rịt 🥶", "#0F766E", "#14B8A6"],
        ["📱", "Ủa alo? 📞", "#1E293B", "#475569"],
        ["⚡", "Gì vậy trời? ⚡", "#78350F", "#D97706"],
        ["❓", "Cái quái gì vậy? ❓", "#0F172A", "#334155"],
        ["🤦‍♀️", "Chịu luôn á 🤦‍♀️", "#14532D", "#15803D"],
        ["🏳️", "Em chịu, em chịu thật 🏳️", "#334155", "#64748B"],
        ["🥺", "Xin lỗi được chưa? 🥺", "#4C1D95", "#7C3AED"],
        ["💀", "Hết cứu nổi ca này rồi vĩnh biệt", "#090D16", "#1E293B"],
        ["😤", "Nín ngay và luôn cấm cãi!", "#713F12", "#B45309"],
        ["🥀", "Tự nhiên cái trầm cảm ngang", "#0F172A", "#1E293B"],
        ["🍀", "Xui xẻo bay đi may mắn bay tới", "#14532D", "#16A34A"]
    ]),
    makeVideoCapSec("🌸 Dễ Thương, Em Bé & Ngoan Xinh Yêu", [
        ["🎀", "Cutie Pie 🌸", "#831843", "#F472B6"],
        ["🧸", "Baby Love 💖", "#365314", "#84CC16"],
        ["☁️", "Sweet Dream ✨", "#1E3A8A", "#60A5FA"],
        ["🌸", "Hello Kitty 🐱", "#9D174D", "#FB7185"],
        ["🍵", "Matcha Latte ☕", "#14532D", "#22C55E"],
        ["🎀", "Ngoan xinh yêu của anh đây", "#831843", "#EC4899"],
        ["🧸", "Em bé của anh mãi thôi 🧡", "#7C2D12", "#F97316"]
    ]),
    makeVideoCapSec("🌙 Vibe Chill & Đêm Muộn", [
        ["🌌", "Night Vibes 🌌", "#1E1B4B", "#4338CA"],
        ["🌙", "2:00 AM Thoughts 🌙", "#0F172A", "#1E293B"],
        ["🌧️", "Rainy Day ☕🌧️", "#1E293B", "#475569"],
        ["✨", "Golden Hour ✨", "#713F12", "#D97706"],
        ["🌙", "2:00 AM Thoughts miên man", "#0F172A", "#1E40AF"],
        ["🌧️", "Đang suy tình giữa màn đêm", "#1E293B", "#334155"],
        ["🧠", "Overthinking lúc nửa đêm", "#4C1D95", "#7C3AED"],
        ["☕", "Cà phê một mình ngắm mưa rơi", "#334155", "#475569"],
        ["💤", "Buồn ngủ xíu ngang không chịu nổi", "#1E3A8A", "#2563EB"],
        ["🏙️", "Thành phố lên đèn em nhớ anh", "#0F172A", "#1D4ED8"],
        ["🍂", "Một thoáng nhớ nhung ngẩn ngơ", "#451A03", "#92400E"]
    ]),
    makeVideoCapSec("🌿 Chữa Lành & Bình Yên", [
        ["🍵", "Chữa lành tâm hồn bình yên", "#14532D", "#15803D"],
        ["🧘‍♂️", "Tâm bất biến giữa dòng đời vạn biến", "#3F6212", "#65A30D"],
        ["🌻", "Sống chậm lại, yêu thương nhiều hơn", "#166534", "#22C55E"],
        ["🍵", "Uống miếng trà, ngắm mây trời trôi", "#334155", "#64748B"],
        ["🏡", "Một ngày bình yên không âu lo", "#1E293B", "#475569"],
        ["🌅", "Biết ơn mỗi sớm mai thức dậy", "#78350F", "#D97706"],
        ["🍃", "Thả trôi mọi muộn phiền âu lo", "#0F766E", "#14B8A6"],
        ["🧭", "Tìm lại chính mình giữa bộn bề", "#312E81", "#6366F1"],
        ["🕊️", "Cứ an yên rồi mọi chuyện sẽ ổn", "#1E293B", "#475569"]
    ]),
    makeVideoCapSec("💎 Luxury VIP & Rich Kid", [
        ["🏆", "BILLIONAIRE MINDSET 💰", "#713F12", "#CA8A04"],
        ["💎", "BLACK CARD MEMBER 💳", "#0F172A", "#334155"],
        ["✨", "EMERALD GLOW ✨", "#065F46", "#10B981"],
        ["🕶️", "OOTD VIP 🕶️", "#111827", "#374151"],
        ["👑", "Rich Kid phố cổ chánh hiệu", "#78350F", "#D97706"],
        ["🏰", "Bảo bối của nhà tài phiệt", "#713F12", "#B45309"],
        ["⌚", "Rolex sáng loáng trên cổ tay", "#14532D", "#15803D"],
        ["🏎️", "Siêu xe lướt gió đại lộ", "#7F1D1D", "#DC2626"],
        ["💵", "Không có gì ngoài tiền và điều kiện", "#365314", "#65A30D"]
    ]),
    makeVideoCapSec("⚡ Cyberpunk & Neon Glow", [
        ["🕹️", "SYSTEM OVERLOAD 👾", "#064E3B", "#10B981"],
        ["🪩", "RETRO WAVE 📼", "#581C87", "#A855F7"],
        ["🧪", "TOXIC VIBES ☣️", "#14532D", "#22C55E"],
        ["🤖", "CYBERPUNK 2077 tương lai", "#0369A1", "#0EA5E9"],
        ["💻", "Hacker mũ trắng ngầu lòi", "#0F172A", "#1E293B"],
        ["🤖", "AI Robot thời đại 4.0 🤖", "#1E3A8A", "#3B82F6"],
        ["🌐", "GLITCH MATRIX lỗi không gian", "#065F46", "#059669"],
        ["🌅", "Vaporwave hoàng hôn tím", "#4C1D95", "#9333EA"]
    ]),
    makeVideoCapSec("🐱 Thú Cưng, Đồ Ăn & Trà Sữa", [
        ["👑", "Boss mèo quyền lực vô đối", "#713F12", "#CA8A04"],
        ["🐶", "Chó ngoan không sủa bậy", "#065F46", "#10B981"],
        ["🥺", "Dễ thương xỉu up xỉu down", "#581C87", "#9333EA"],
        ["😠", "Đang dỗi không thèm nói chuyện", "#7F1D1D", "#DC2626"],
        ["🥐", "Bánh mì bơ sữa ngọt ngào", "#78350F", "#D97706"],
        ["🐰", "Thỏ con ngơ ngác đáng yêu", "#831843", "#F472B6"],
        ["🧋", "Làm cốc trà sữa 70% đường", "#3F6212", "#84CC16"],
        ["🍜", "Hôm nay ăn gì cả thế giới ơi", "#854D0E", "#CA8A04"],
        ["🍗", "Gà rán giòn rụm béo ngậy", "#7C2D12", "#EA580C"],
        ["🥩", "Nướng thịt xèo xèo cùng chiến hữu", "#9A3412", "#C2410C"],
        ["🍕", "Ăn xong rồi lại muốn ăn tiếp", "#365314", "#65A30D"],
        ["🍰", "Giảm cân là chuyện của ngày mai", "#831843", "#BE185D"]
    ])
].filter(s => s.items.length > 0);
const customExtraSections = [musicCaptionsSection, animatedCaptionsSection, lifestyleCaptionsSection].concat(videoExtraSections).concat(cloudArchiveSection).concat([weekdayCaptionsSection]).concat(
    dvOverlays.filter(s => !s.section.includes("General") && !s.section.includes("Decorative by Locket"))
);

// Use DuyVinh's proven compact camera_filter_config structure, pointing images to Tommm's GitHub!
const dvFilterCfg = JSON.parse(dvRc.camera_filter_config);
const removeIds = new Set(["sticker_binh_luan_minh_tue", "cmt_locket"]);
dvFilterCfg.remote_filters = (dvFilterCfg.remote_filters || []).filter(rf => !removeIds.has(rf.id)).map(rf => {
    const isAi = fs.existsSync(path.join(baseDir, 'assets', 'ai', `${rf.id}.png`));
    const sub = isAi ? 'ai' : 'frames';
    const cloudUrl = `${ghRawBase}/assets/${sub}/${rf.id}.png`;
    rf.imageUrl = cloudUrl;
    rf.iconUrl = cloudUrl;
    rf.overlayImageUrl = cloudUrl;
    rf.overlayImageURL = cloudUrl;
    if (rf.icon) {
        rf.icon.url = cloudUrl;
        rf.icon.iconUrl = cloudUrl;
        rf.icon.remoteImage = cloudUrl;
    }
    return rf;
});
dvFilterCfg.picker_filters = (dvFilterCfg.picker_filters || []).filter(id => !removeIds.has(id));
for (const sec of (dvFilterCfg.sheet_filters || [])) {
    sec.filter_ids = (sec.filter_ids || []).filter(id => !removeIds.has(id));
}

// Move infrastructure/upload keys to default-only map so live server upload pipeline is never overwritten blindly
const defaultOnlyRcEntries = {};
for (const dk of [
    "upload_main",
    "cdn_domain_replacements",
    "cdn_domain_replacements_video",
    "storage_bucket",
    "storage_bucket_video",
    "camera_filter_storage_bucket",
    "firestore_refresh_v2",
    "firestore_refresh_v3",
]) {
    if (dvRc[dk] !== undefined) {
        defaultOnlyRcEntries[dk] = dvRc[dk];
    }
}
defaultOnlyRcEntries["overlay_navigator_enabled"] = "true";
defaultOnlyRcEntries["overlays_v2_config"] = JSON.stringify({ suggestions_enabled: true });
defaultOnlyRcEntries["journal_activity_bar_enabled"] = "true";
defaultOnlyRcEntries["streak_config"] = JSON.stringify({ minimum_recovery_count: 0, minimum_display_count: 0 });
defaultOnlyRcEntries["camera_microphone_enabled"] = "true";
defaultOnlyRcEntries["microphone_enabled"] = "true";
defaultOnlyRcEntries["video_sound_enabled"] = "true";
defaultOnlyRcEntries["zoom_enabled"] = "true";

// Surgical baseRcEntries: ONLY overwrite verified Gold, Ads-removal, Telemetry, Paywall, Cache & Badge keys —
// never clobber Locket 2.74.0's live Camera UI / Navigation / A-B flags!
const baseRcEntries = {};
for (const gk of [
    "paywall_presentation_config", "android_subscribe_gold_button_enabled",
    "profile_badge_visible", "lunar_new_year_app_icon_enabled", "star_sign_caption_image_url",
    "history_ads_mode", "history_ads_prefetch_count", "history_ads_prefetch_immediate",
    "history_ads_prefetch_reroute", "history_ads_dynamic_insertion", "history_ads_refresh_prefetch_on_foreground",
    "history_ads_floor_price", "history_ads_floor_price_att", "history_ad_log_displayed_on_background",
    "history_ads_debug_menu", "history_ads_nimbus_interceptors", "history_ads_nimbus_formats",
    "sentry_sample_rate", "sentry_network_tracing", "sentry_performance_tracking",
    "sentry_trace_sample_rate", "sentry_profiles_sample_rate",
    "max_friends_count", "friend_limit_mode", "soft_friend_limit_threshold_count",
    "show_friend_limit_on_cam", "signup_max_friends_count", "celebrity_inbox_limit",
    "celebrity_inbox_enabled", "celebrity_vip_qr_redemption_enabled",
    "moment_views_enabled", "moment_views_v2", "record_moment_views", "notify_moment_views",
    "captions_enabled", "music_caption_enabled", "music_caption_song_preview_enabled",
    "link_caption_link_enabled", "rollcall_enabled", "rollcall_profile_button",
    "camera_filter_fetch_cache_max_age_seconds"
]) {
    if (dvRc[gk] !== undefined) baseRcEntries[gk] = dvRc[gk];
}
baseRcEntries["profile_badge_visible"] = "true";
baseRcEntries["beta_features_enabled"] = "true";
baseRcEntries["zoom_enabled"] = "true";
baseRcEntries["camera_microphone_enabled"] = "true";
baseRcEntries["microphone_enabled"] = "true";
baseRcEntries["overlay_navigator_enabled"] = "true";
baseRcEntries["overlays_v2_config"] = JSON.stringify({
    suggestions_enabled: true,
    logging_enabled: false,
    remember_suggestions: false,
    fetch_from_server: false
});
baseRcEntries["captions_enabled"] = "true";
baseRcEntries["music_caption_enabled"] = "true";
baseRcEntries["music_caption_song_preview_enabled"] = "true";
baseRcEntries["video_sound_enabled"] = "true";
baseRcEntries["audio_session_deactivation_enabled"] = "true";
baseRcEntries["fetch_users_from_cloud_function"] = "true";
baseRcEntries["user_cache_max_age_sec"] = "172800";
baseRcEntries["friends_cache_max_age_sec"] = "2592000";
baseRcEntries["camera_filter_fetch_cache_max_age_seconds"] = "0";
baseRcEntries["liquid_glass_navigation_enabled"] = "true";
baseRcEntries["liquid_glass_camera_enabled"] = "true";
baseRcEntries["camera_v2_enabled"] = "true";
baseRcEntries["camera_v2"] = "true";
baseRcEntries["new_camera_enabled"] = "true";
baseRcEntries["new_camera_ui_enabled"] = "true";
baseRcEntries["camera_ui_v2_enabled"] = "true";
baseRcEntries["camera_redesign_enabled"] = "true";
baseRcEntries["redesigned_camera_enabled"] = "true";
baseRcEntries["camera_styles_enabled"] = "true";
baseRcEntries["camera_style_enabled"] = "true";
baseRcEntries["camera_style_picker_enabled"] = "true";
baseRcEntries["camera_presets_enabled"] = "true";
baseRcEntries["camera_lenses_enabled"] = "true";
baseRcEntries["camera_modes_enabled"] = "true";
baseRcEntries["camera_looks_enabled"] = "true";
baseRcEntries["camera_effects_enabled"] = "true";
baseRcEntries["camera_zoom_v2_enabled"] = "true";
baseRcEntries["camera_zoom_enabled"] = "true";
baseRcEntries["camera_zoom_pill_enabled"] = "true";
baseRcEntries["zoom_pill_enabled"] = "true";
baseRcEntries["zoom_controls_enabled"] = "true";
baseRcEntries["camera_zoom_controls_enabled"] = "true";
baseRcEntries["multi_lens_zoom_enabled"] = "true";
baseRcEntries["optical_zoom_enabled"] = "true";
baseRcEntries["zoom_presets_enabled"] = "true";
baseRcEntries["zoom_selector_enabled"] = "true";
baseRcEntries["lens_switcher_enabled"] = "true";
baseRcEntries["timer_enabled"] = "true";
baseRcEntries["camera_timer_enabled"] = "true";
baseRcEntries["self_timer_enabled"] = "true";
baseRcEntries["countdown_timer_enabled"] = "true";
baseRcEntries["camera_countdown_enabled"] = "true";
baseRcEntries["timer"] = "true";
baseRcEntries["camera_controls_v2_enabled"] = "true";
baseRcEntries["new_camera_controls_enabled"] = "true";
baseRcEntries["camera_toolbar_v2_enabled"] = "true";
baseRcEntries["viewfinder_v2_enabled"] = "true";
baseRcEntries["camera_hud_v2_enabled"] = "true";
baseRcEntries["capture_controls_v2_enabled"] = "true";
baseRcEntries["camera_sheet_v2_enabled"] = "true";
baseRcEntries["camera_filter_v2_enabled"] = "true";
baseRcEntries["camera_filter_sheet_enabled"] = "true";
baseRcEntries["camera_filter_sheet_selection_enabled"] = "true";
baseRcEntries["camera_filter_unlocked"] = "true";
baseRcEntries["camera_filters_unlocked"] = "true";
baseRcEntries["camera_filter_requires_gold"] = "false";
baseRcEntries["camera_filters_requires_gold"] = "false";
baseRcEntries["filter_selection_enabled"] = "true";
baseRcEntries["sheet_filters_selectable"] = "true";
baseRcEntries["reference_image_attachment_enabled"] = "true";
baseRcEntries["face_filters_enabled"] = "true";
baseRcEntries["ar_filters_enabled"] = "true";
baseRcEntries["photo_filters_enabled"] = "true";
baseRcEntries["create_filter_enabled"] = "true";
baseRcEntries["create_look_enabled"] = "true";
baseRcEntries["ai_looks_enabled"] = "true";
baseRcEntries["looks_enabled"] = "true";
baseRcEntries["camera_filter_looks_enabled"] = "true";
baseRcEntries["camera_timer"] = "true";
baseRcEntries["self_timer"] = "true";
baseRcEntries["countdown_timer"] = "true";
baseRcEntries["timer_button_enabled"] = "true";
baseRcEntries["camera_timer_button_enabled"] = "true";
baseRcEntries["camera_zoom_pill"] = "true";
baseRcEntries["zoom_pill"] = "true";
baseRcEntries["zoom_controls"] = "true";
baseRcEntries["multi_lens_picker_enabled"] = "true";
baseRcEntries["lens_picker_enabled"] = "true";
baseRcEntries["camera_lens_picker_enabled"] = "true";
baseRcEntries["camera_controls_v2"] = "true";
baseRcEntries["camera_hud_v2"] = "true";
baseRcEntries["camera_toolbar_v2"] = "true";
baseRcEntries["camera_ui_v2"] = "true";
baseRcEntries["new_camera_ui"] = "true";
baseRcEntries["new_camera_controls"] = "true";
baseRcEntries["redesigned_camera"] = "true";
baseRcEntries["camera_redesign"] = "true";
baseRcEntries["camera_top_bar_v2_enabled"] = "true";
baseRcEntries["camera_bottom_bar_v2_enabled"] = "true";
baseRcEntries["camera_layout_v2_enabled"] = "true";
baseRcEntries["camera_viewfinder_v2_enabled"] = "true";
baseRcEntries["camera_controls_redesign_enabled"] = "true";
baseRcEntries["camera_v2_config"] = JSON.stringify({
    enabled: true,
    timer: true,
    timer_button: true,
    zoom_pill: true,
    zoom_controls: true,
    effects: true,
    filters: true,
    styles: true,
    dazz_cam: true,
    flash_top: true
});
baseRcEntries["face_effects_enabled"] = "true";
baseRcEntries["camera_effects_v2_enabled"] = "true";
baseRcEntries["ai_camera_effects_enabled"] = "true";
baseRcEntries["selfie_filters_enabled"] = "true";
baseRcEntries["beauty_filters_enabled"] = "true";
baseRcEntries["ar_effects_enabled"] = "true";
baseRcEntries["create_ai_filter_enabled"] = "true";
baseRcEntries["custom_ai_filters_enabled"] = "true";
baseRcEntries["filter_looks_enabled"] = "true";
baseRcEntries["user_filters_enabled"] = "true";
baseRcEntries["camera_filter_v2"] = "true";
baseRcEntries["open_sheet_immediately"] = "false";
baseRcEntries["openSheetImmediately"] = "false";
baseRcEntries["capture_timer_enabled"] = "true";
baseRcEntries["photo_timer_enabled"] = "true";
baseRcEntries["camera_self_timer_enabled"] = "true";
baseRcEntries["countdown_enabled"] = "true";
baseRcEntries["wide_angle_toggle_enabled"] = "true";
baseRcEntries["selfie_wide_angle_enabled"] = "true";
baseRcEntries["zoom_bar_enabled"] = "true";
baseRcEntries["camera_zoom_bar_enabled"] = "true";
baseRcEntries["camera_quick_zoom_enabled"] = "true";
baseRcEntries["camera_filter_bar_enabled"] = "true";
baseRcEntries["inline_filter_picker_enabled"] = "true";
baseRcEntries["filter_carousel_enabled"] = "true";
baseRcEntries["quick_filter_picker_enabled"] = "true";
baseRcEntries["camera_chrome_v2_enabled"] = "true";
baseRcEntries["camera_overlay_v2_enabled"] = "true";
baseRcEntries["camera_screen_v2_enabled"] = "true";
baseRcEntries["camera_view_v2_enabled"] = "true";
baseRcEntries["camera_interface_v2_enabled"] = "true";
baseRcEntries["new_camera_interface_enabled"] = "true";
baseRcEntries["modern_camera_ui_enabled"] = "true";
baseRcEntries["unified_camera_controls_enabled"] = "true";
baseRcEntries["redesigned_camera_controls_enabled"] = "true";
baseRcEntries["viewfinder_controls_v2_enabled"] = "true";
baseRcEntries["viewfinder_toolbar_v2_enabled"] = "true";
baseRcEntries["capture_ui_v2_enabled"] = "true";
baseRcEntries["capture_toolbar_v2_enabled"] = "true";
baseRcEntries["capture_view_v2_enabled"] = "true";
baseRcEntries["capture_screen_v2_enabled"] = "true";
baseRcEntries["new_capture_ui_enabled"] = "true";
baseRcEntries["capture_redesign_enabled"] = "true";
baseRcEntries["camera_v3_enabled"] = "true";
baseRcEntries["shutter_controls_v2_enabled"] = "true";
baseRcEntries["camera_timer_ui_enabled"] = "true";
baseRcEntries["self_timer_button_enabled"] = "true";
baseRcEntries["timer_picker_enabled"] = "true";
baseRcEntries["shutter_timer_enabled"] = "true";
baseRcEntries["photo_countdown_enabled"] = "true";
baseRcEntries["zoom_pill_v2_enabled"] = "true";
baseRcEntries["bottom_zoom_pill_enabled"] = "true";
baseRcEntries["segmented_zoom_enabled"] = "true";
baseRcEntries["zoom_buttons_enabled"] = "true";
baseRcEntries["camera_zoom_picker_enabled"] = "true";
baseRcEntries["ultra_wide_button_enabled"] = "true";
baseRcEntries["front_wide_angle_enabled"] = "true";
baseRcEntries["selfie_zoom_enabled"] = "true";
baseRcEntries["camera_lens_switcher_enabled"] = "true";
baseRcEntries["camera_multi_lens_enabled"] = "true";
baseRcEntries["effects_button_v2_enabled"] = "true";
baseRcEntries["camera_effects_button_enabled"] = "true";
baseRcEntries["effects_v2_enabled"] = "true";
baseRcEntries["camera_looks_v2_enabled"] = "true";
baseRcEntries["looks_v2_enabled"] = "true";
baseRcEntries["create_look_v2_enabled"] = "true";
baseRcEntries["custom_looks_enabled"] = "true";
baseRcEntries["user_looks_enabled"] = "true";
baseRcEntries["look_creation_enabled"] = "true";
baseRcEntries["face_effects_v2_enabled"] = "true";
baseRcEntries["filter_button_v2_enabled"] = "true";
baseRcEntries["filters_v2_enabled"] = "true";
baseRcEntries["camera_filters_v2_enabled"] = "true";
baseRcEntries["effects_picker_enabled"] = "true";
baseRcEntries["camera_looks_config"] = JSON.stringify({ enabled: true, create_enabled: true, inline_picker: true });
baseRcEntries["dazz_cam_enabled"] = "true";
baseRcEntries["dazz_enabled"] = "true";
baseRcEntries["retro_camera_enabled"] = "true";
baseRcEntries["retro_cameras_enabled"] = "true";
baseRcEntries["vintage_cameras_enabled"] = "true";
baseRcEntries["digital_cameras_enabled"] = "true";
baseRcEntries["film_cameras_enabled"] = "true";
baseRcEntries["film_camera_enabled"] = "true";
baseRcEntries["instant_cameras_enabled"] = "true";
baseRcEntries["special_cameras_enabled"] = "true";
baseRcEntries["live_camera_filters_enabled"] = "true";
baseRcEntries["live_filters_enabled"] = "true";
baseRcEntries["v2_refresh"] = "true";
baseRcEntries["is_testflight"] = "true";
baseRcEntries["testflight"] = "true";
baseRcEntries["test_flight_purchase_override_enabled"] = "true";
baseRcEntries["debug_section_in_profile_menu"] = "true";
baseRcEntries["refresh_interval"] = "0";
baseRcEntries["send_to_self_only_mode"] = "always_enabled";
baseRcEntries["private_moment_enabled"] = "true";
baseRcEntries["private_moments_enabled"] = "true";
baseRcEntries["custom_audience_enabled"] = "true";
baseRcEntries["audience_selection_enabled"] = "true";
baseRcEntries["post_audience_selection_enabled"] = "true";
baseRcEntries["reply_moment_photo_enabled"] = "true";
baseRcEntries["reply_moment_video_enabled"] = "true";
baseRcEntries["reply_prototype_enabled"] = "true";
baseRcEntries["history_activity_reply_enabled"] = "true";
baseRcEntries["moment_reply_enabled"] = "true";
baseRcEntries["moment_photo_reply_enabled"] = "true";
baseRcEntries["moment_video_reply_enabled"] = "true";
baseRcEntries["reply_with_photo_enabled"] = "true";
baseRcEntries["reply_with_video_enabled"] = "true";
baseRcEntries["reply_with_camera_enabled"] = "true";
baseRcEntries["reply_with_screen_recording_enabled"] = "true";
baseRcEntries["screen_recording_reply_enabled"] = "true";
baseRcEntries["conversations_enabled"] = "true";
baseRcEntries["conversation_reactions"] = "true";
baseRcEntries["chat_reactions_enabled"] = "true";
baseRcEntries["chat_read_receipts"] = "true";
baseRcEntries["chat_media_enabled"] = "true";
baseRcEntries["chat_photo_enabled"] = "true";
baseRcEntries["chat_video_enabled"] = "true";
baseRcEntries["chat_camera_reply_enabled"] = "true";
baseRcEntries["chat_screen_recording_enabled"] = "true";
baseRcEntries["messages_integration"] = "true";
baseRcEntries["notification_reply_body_visible"] = "true";
baseRcEntries["video_sound_enabled"] = "true";
baseRcEntries["hide_chat_button"] = "false";

// Video 45s & Clean Camera Roll Video RC keys (camera, camera_roll, camera_config, live_photos được JSON-merge runtime).
baseRcEntries["longer_camera_roll_videos_enabled"] = "true";
baseRcEntries["camera_roll_preview_enabled"] = "true";
baseRcEntries["camera_roll_video_enabled"] = "true";
baseRcEntries["camera_roll_video_upload_enabled"] = "true";
baseRcEntries["internal_camera_roll_video_upload_enabled"] = "true";
baseRcEntries["longer_video"] = "true";
baseRcEntries["longerVideo"] = "true";
baseRcEntries["longer_video_enabled"] = "true";
baseRcEntries["longer_videos_enabled"] = "true";
baseRcEntries["long_video_enabled"] = "true";
baseRcEntries["video"] = "true";
baseRcEntries["video_60s"] = "true";
baseRcEntries["longer_video_60s"] = "true";
baseRcEntries["can_record_long_video"] = "true";
baseRcEntries["can_record_60s_video"] = "true";
baseRcEntries["can_upload_60s_video"] = "true";
baseRcEntries["camera_roll_video_max_duration"] = "60";
baseRcEntries["camera_roll_max_duration"] = "60";
baseRcEntries["camera_roll_duration"] = "60";
baseRcEntries["video_max_duration"] = "60";
baseRcEntries["max_video_duration"] = "60";
baseRcEntries["video_duration"] = "60";
baseRcEntries["video_length_seconds"] = "60";
baseRcEntries["max_video_length"] = "60";
baseRcEntries["max_video_length_seconds"] = "60";
baseRcEntries["longer_video_max_duration"] = "60";
baseRcEntries["trim_max_duration"] = "60";
baseRcEntries["video_trim_max_duration"] = "60";
baseRcEntries["gold_max_duration"] = "60";
baseRcEntries["goldMaxDuration"] = "60";
baseRcEntries["quality_mbps"] = "0.6";
baseRcEntries["qualityMbps"] = "0.6";
baseRcEntries["camera_quality_mbps"] = "0.65";
baseRcEntries["camera_roll_quality_mbps"] = "0.6";
baseRcEntries["video_quality_mbps"] = "0.6";
baseRcEntries["video_bitrate"] = "600000";
baseRcEntries["bitrate"] = "600000";
baseRcEntries["upload_main_image_quality"] = "0.6";
baseRcEntries["upload_thumbnail_image_quality"] = "0.8";
baseRcEntries["rollcall_share_templates"] = JSON.stringify({ "templates": ["bold", "pop_off", "stacking", "full_screen", "shadow_box", "collage", "pop_collage"], "random_order": false });
baseRcEntries["time_travel_rewind_v2_share_templates"] = JSON.stringify({ "templates": ["rounded_square", "grid_collage", "cutout_collage", "rounded_square_bold", "wall_calendar"], "random_order": false });
baseRcEntries["feature_discovery_popup_config"] = JSON.stringify({
    "tag": "LOCKET GOLD",
    "tag_gradient": true,
    "tag_style": "gold_gradient",
    "title": "✨Tommm✨",
    "feature_set": [{
        "title": "Trải nghiệm Locket Gold nào! 💛",
        "body": "Đã mở khoá thành công Locket Gold! Hãy lưu giữ khoảnh khắc đáng nhớ và tận hưởng các tính năng cao cấp nhé!",
        "imageURL": "https://tommm1207.github.io/locket-tommm-studio/assets/welcome_icon.png"
    }],
    "primary_button_title": "Bắt đầu ngay",
    "campaign": "locket_gold_welcome_by_tommm_v15",
    "start_at": "2020-01-01T00:00:00",
    "end_at": "2099-12-31T23:59:59",
    "use_local_time_zone": true
});
// Build clean PNG Frame & 4-Cut Photobooth filter definitions (handled by Tommm Cloudflare Worker, 100% original face)
const framesManifest = JSON.parse(fs.readFileSync(path.join(dataDir, 'frames_manifest.json'), 'utf8'));
const mergedFilterCfg = JSON.parse(fs.readFileSync(path.join(dataDir, 'merged_camera_filter_config.json'), 'utf8'));
const filterMetaById = new Map();
for (const rf of (dvFilterCfg.remote_filters || [])) {
    const id = rf.id || rf.uid;
    if (id && !removeIds.has(id)) filterMetaById.set(id, rf);
}
for (const rf of (mergedFilterCfg.remote_filters || [])) {
    const id = rf.id || rf.uid;
    if (id && !removeIds.has(id) && !filterMetaById.has(id)) filterMetaById.set(id, rf);
}

const aiHotIds = [
    "stk_tai_tho", "stk_mu_ngu_khoc", "stk_jollibee", "stk_nak_ve_than",
    "stk_gojo_satoru", "stk_shopee_food", "fireworks", "harry_potter",
    "minecraft", "fire_flame", "giant_spider", "ocean_underwater",
    "ufo_alien", "sweat_hearts", "volcano_lava", "rain_storm",
    "fortnite_llama", "watercolor_art", "golden_hour"
];
const extraAiIds = [
    "rose_flower", "shrek_ogre", "superhero_cape", "spooky_ghost",
    "pirate_hat", "jungle_leaf", "cute_zombie"
];
const allCustomAiIds = aiHotIds.concat(extraAiIds);

const compactAiFilters = allCustomAiIds.map(id => {
    const src = filterMetaById.get(id) || {};
    const colors = Array.isArray(src.colors) && src.colors.length >= 2 ? src.colors : ["#EC4899", "#F59E0B"];
    const emoji = (src.icon && src.icon.emoji) || "✨";
    return [id, src.name || id, colors[0], colors[1], emoji];
});

const compactLutFilters = [];
const lutIds = [];

const photoboothIds = [
    "pb_tra_sua_boba", "pb_korea_film_scrapbook", "pb_kawaii_pink_4photo", "pb_lavender_moonlight",
    "pb_sweet_day_pastel", "pb_sunny_mood", "pb_photoism_noir", "pb_digicam_y2k_2000s",
    "pb_glossy_chinese_red", "pb_matcha_cream_4cut",
    "photobooth_4cut", "photobooth_cute", "frame_berry_days", "frame_happy_snap", "frame_sky_diary",
    "pb_holo_4cut", "pb_scrapbook_ripped_4cut", "pb_ripped_paper_4cut", "pb_denim_ripped_2x2",
    "pb_cortis_4cut", "pb_cortis_v1", "pb_cortis_v2", "pb_ech_xanh", "pb_galaxy",
    "pb_meo_dang_yeu_4cut", "pb_photobooth_hello_kitty", "pb_shinchan_4cut", "pb_strawberry",
    "pb_supperman_4cut", "pb_trung_bac_thao", "pb_vien_hello_kitty", "pb_vintage"
].filter(id => framesManifest[id]);

const newspaperIds = [
    "pb_bao_thoi_su_4cut", "pb_nhat_bao_vn_4cut", "pb_breaking_news_4cut",
    "pb_vogue_news_4cut", "pb_bao_trang_nhat_1cut", "pb_nhat_bao_retro_1cut"
].filter(id => framesManifest[id]);

const tinhIds = [
    "tinh_ha_noi", "tinh_tphcm", "tinh_hai_phong", "tinh_da_nang", "tinh_hue", "tinh_can_tho",
    "tinh_quang_ninh", "tinh_cao_bang", "tinh_lang_son", "tinh_tuyen_quang", "tinh_lao_cai",
    "tinh_thai_nguyen", "tinh_phu_tho", "tinh_bac_ninh", "tinh_hung_yen", "tinh_ninh_binh",
    "tinh_lai_chau", "tinh_dien_bien", "tinh_son_la", "tinh_thanh_hoa", "tinh_nghe_an",
    "tinh_ha_tinh", "tinh_quang_tri", "tinh_quang_ngai", "tinh_gia_lai", "tinh_khanh_hoa",
    "tinh_dak_lak", "tinh_lam_dong", "tinh_dong_nai", "tinh_tay_ninh", "tinh_dong_thap",
    "tinh_vinh_long", "tinh_an_giang", "tinh_ca_mau"
].filter(id => framesManifest[id]);

const singleFrameIds = Object.keys(framesManifest).filter(
    id => !photoboothIds.includes(id) && !newspaperIds.includes(id) && !tinhIds.includes(id) && !id.startsWith("nm_") && !id.startsWith("fx_")
);

const nmFrameMeta = {
    nm_polaroid_vintage: { name: "Polaroid Vintage", colors: ["#F5ECD8", "#9A7B56"], emoji: "📸", sfSymbol: "photo.on.rectangle" },
    nm_giang_sinh_len_am: { name: "Giáng Sinh Len Ấm", colors: ["#A81C24", "#F8ECD2"], emoji: "🧶", sfSymbol: "snowflake" },
    nm_soulmate: { name: "Soulmate", colors: ["#1C121A", "#F472B6"], emoji: "💞", sfSymbol: "heart.fill" },
    nm_love_postcard: { name: "Love Postcard", colors: ["#DC3044", "#2563EB"], emoji: "💌", sfSymbol: "envelope.fill" },
    nm_giang_sinh_tuan_loc: { name: "Giáng Sinh Tuần Lộc", colors: ["#882C18", "#FBBF24"], emoji: "🦌", sfSymbol: "sparkles" },
    nm_giang_sinh_selfie: { name: "Giáng Sinh Selfie", colors: ["#B91C1C", "#22C55E"], emoji: "🎄", sfSymbol: "camera.fill" },
    nm_ho_ho_ho: { name: "Ho Ho Ho!", colors: ["#DC2626", "#15803D"], emoji: "🎅", sfSymbol: "gift.fill" },
    nm_chung_minh_la_ban: { name: "Chúng Mình Là Bạn", colors: ["#F43F5E", "#FFF1F2"], emoji: "🤝", sfSymbol: "person.2.fill" },
    nm_son_tung_mtp: { name: "Sơn Tùng MTP", colors: ["#FE2C55", "#20D5EC"], emoji: "💬", sfSymbol: "text.bubble.fill" },
    nm_ronaldo_siuuu: { name: "Ronaldo SIUUU", colors: ["#DC2626", "#F59E0B"], emoji: "⚽", sfSymbol: "text.bubble.fill" },
    nm_phai_luon_tu_te: { name: "Phải Luôn Tử Tế", colors: ["#10B981", "#A7F3D0"], emoji: "🌿", sfSymbol: "text.bubble.fill" },
    nm_chi_can_mot_vet_xuoc: { name: "Chỉ Cần Một Vết Xước", colors: ["#F59E0B", "#1F2937"], emoji: "⚡", sfSymbol: "text.bubble.fill" },
    nm_trend_tic_toc: { name: "Trend Tíc Tóc", colors: ["#0EA5E9", "#FE2C55"], emoji: "🎵", sfSymbol: "text.bubble.fill" },
    nm_ai_cho_xinh_vay: { name: "Ai Cho Xinh Vậy", colors: ["#EC4899", "#FBCFE8"], emoji: "💖", sfSymbol: "text.bubble.fill" },
    nm_tam_cuoi_dang_dang: { name: "Tấm Cuối Đáng Đăng", colors: ["#7C3AED", "#C4B5FD"], emoji: "✨", sfSymbol: "text.bubble.fill" },
    nm_locket_camera: { name: "Locket Camera", colors: ["#111827", "#EF4444"], emoji: "📷", sfSymbol: "viewfinder" },
    nm_spotify_pc: { name: "Spotify PC", colors: ["#121212", "#1ED760"], emoji: "🎧", sfSymbol: "music.note" },
    nm_spotify_hong: { name: "Spotify Hồng", colors: ["#FDE2EE", "#EC4899"], emoji: "💗", sfSymbol: "music.note" },
    nm_dia_than_classic: { name: "Đĩa Than Classic", colors: ["#121115", "#F5C451"], emoji: "💿", sfSymbol: "opticaldisc" },
    nm_dia_than_hong: { name: "Đĩa Than Chill", colors: ["#2A143D", "#F472B6"], emoji: "💿", sfSymbol: "opticaldisc" },
    nm_fuji_film: { name: "Fuji Film", colors: ["#101212", "#22C55E"], emoji: "🎞️", sfSymbol: "film" },
    nm_gay_meter: { name: "Gay Meter Random", colors: ["#EC4899", "#3B82F6"], emoji: "🌈", sfSymbol: "sparkles" },
    nm_chua_som: { name: "Chưa Sớm", colors: ["#0F172A", "#6366F1"], emoji: "🌙", sfSymbol: "moon.stars.fill" },
    nm_bang_tin_khan: { name: "Bảng Tin Khẩn", colors: ["#DC2626", "#FACC15"], emoji: "🚨", sfSymbol: "tv.fill" },
    nm_ve_gui_xe: { name: "Vé Gửi Xe", colors: ["#FEF08A", "#E11D48"], emoji: "🎫", sfSymbol: "ticket.fill" },
    nm_vo_hoc_sinh: { name: "Vở Học Sinh", colors: ["#FEFCE8", "#1E3A8A"], emoji: "📒", sfSymbol: "book.fill" },
    nm_giao_vien_cham_bai: { name: "Giáo Viên Chấm Bài", colors: ["#FFFFFF", "#DC2626"], emoji: "✍️", sfSymbol: "pencil" },
    nm_nhiem_vu_hom_nay: { name: "Nhiệm Vụ Hôm Nay", colors: ["#1D4ED8", "#38BDF8"], emoji: "⚔️", sfSymbol: "checkmark.seal.fill" },
    nm_hoa_don_di_choi: { name: "Hóa Đơn Đi Chơi", colors: ["#F8FAFC", "#DC2626"], emoji: "🧾", sfSymbol: "doc.text.fill" },
    nm_khong_can_ai_duyet: { name: "Không Cần Ai Duyệt", colors: ["#1E293B", "#38BDF8"], emoji: "😎", sfSymbol: "quote.bubble.fill" },
    nm_ban_la_gi: { name: "Bạn Là Gì?", colors: ["#9D174D", "#F9A8D4"], emoji: "✨", sfSymbol: "quote.bubble.fill" },
    nm_ong_troi_that_bat_cong: { name: "Ông Trời Thật Bất Công", colors: ["#581C87", "#C084FC"], emoji: "🌩️", sfSymbol: "quote.bubble.fill" },
    nm_yeu_giau_chu_co_phai: { name: "Yêu Giấu Chứ Có Phải...", colors: ["#BE123C", "#FDA4AF"], emoji: "💗", sfSymbol: "quote.bubble.fill" },
    nm_me_con_em_don_anh_ve: { name: "Mẹ Con Em Đón Anh Về", colors: ["#B45309", "#FDE047"], emoji: "🚗", sfSymbol: "quote.bubble.fill" },
    nm_meo_meme: { name: "Mèo Meme", colors: ["#B45309", "#FEF08A"], emoji: "🐱", sfSymbol: "face.smiling" },
    nm_hai_trai_cay: { name: "Hái Trái Cây", colors: ["#FEF9C3", "#16A34A"], emoji: "🍓", sfSymbol: "leaf.fill" },
    fx_ca_cute: { name: "Cá Cute", colors: ["#A855F7", "#F472B6"], emoji: "🐠", sfSymbol: "sparkles" },
    fx_mua_roi: { name: "Mưa Rơi", colors: ["#1E3A8A", "#38BDF8"], emoji: "🌧️", sfSymbol: "cloud.rain.fill" },
    fx_giot_nuoc: { name: "Giọt Nước Mờ", colors: ["#0369A1", "#BAE6FD"], emoji: "💧", sfSymbol: "drop.fill" },
    fx_giot_nuoc_ro: { name: "Giọt Nước Rõ", colors: ["#0284C7", "#E0F2FE"], emoji: "💧", sfSymbol: "drop" },
    fx_bong_bong: { name: "Bong Bóng", colors: ["#4C1D95", "#F472B6"], emoji: "🫧", sfSymbol: "bubbles.and.sparkles.fill" },
    fx_canh_hoa: { name: "Cánh Hoa", colors: ["#9D174D", "#FBCFE8"], emoji: "🌸", sfSymbol: "sparkles" },
    fx_tuyet_roi: { name: "Tuyết Rơi", colors: ["#1E3A8A", "#E0F2FE"], emoji: "❄️", sfSymbol: "snowflake" },
    fx_sticker_doodle: { name: "Sticker Mặt", colors: ["#BE185D", "#FDE047"], emoji: "✨", sfSymbol: "face.smiling" },
    fx_cau_vong: { name: "Cầu Vồng", colors: ["#6D28D9", "#FACC15"], emoji: "🌈", sfSymbol: "rainbow" },
    fx_buom_xinh: { name: "Bướm Xinh", colors: ["#4338CA", "#F9A8D4"], emoji: "🦋", sfSymbol: "sparkles" },
    fx_sao_lap_lanh: { name: "Lấp Lánh", colors: ["#B45309", "#FEF08A"], emoji: "🌟", sfSymbol: "sparkle" },
    nm_boi_do_hay_den: { name: "Hôm Nay Đỏ Hay Đen?", colors: ["#450A0A", "#FACC15"], emoji: "🎴", sfSymbol: "sparkles" },
    nm_boi_duyen_tinh: { name: "Đường Tình Duyên", colors: ["#831843", "#F9A8D4"], emoji: "💘", sfSymbol: "heart.fill" },
    nm_boi_nay_nen_an_gi: { name: "Nay Nên Ăn Gì?", colors: ["#78350F", "#FBBF24"], emoji: "🍜", sfSymbol: "fork.knife" },
    nm_boi_xem_que: { name: "Xem Quẻ Hôm Nay", colors: ["#2E1065", "#C084FC"], emoji: "🔮", sfSymbol: "moon.stars.fill" },
    pb_tra_sua_boba: { name: "Trà Sữa Boba 4-Cut", colors: ["#F5E5CC", "#78350F"], emoji: "🧋", sfSymbol: "square.grid.2x2" },
    pb_korea_film_scrapbook: { name: "Korea Film 35mm", colors: ["#18181B", "#F59E0B"], emoji: "🎞️", sfSymbol: "square.grid.2x2" },
    pb_kawaii_pink_4photo: { name: "Kawaii Pink 4-Photo", colors: ["#FDE2ED", "#EC4899"], emoji: "🎀", sfSymbol: "square.grid.2x2" },
    pb_lavender_moonlight: { name: "Lavender Moonlight", colors: ["#E0D6FF", "#7C3AED"], emoji: "🌙", sfSymbol: "square.grid.2x2" },
    pb_sweet_day_pastel: { name: "Sweet Day Pastel", colors: ["#FEF3D4", "#F43F5E"], emoji: "🍓", sfSymbol: "square.grid.2x2" },
    pb_sunny_mood: { name: "Sunny Mood 4-Cut", colors: ["#BAE6FD", "#0284C7"], emoji: "☁️", sfSymbol: "square.grid.2x2" },
    pb_photoism_noir: { name: "Photoism Noir", colors: ["#111827", "#E5E7EB"], emoji: "🖤", sfSymbol: "square.grid.2x2" },
    pb_digicam_y2k_2000s: { name: "DigiCam Y2K 2000s", colors: ["#E2E8F0", "#38BDF8"], emoji: "💿", sfSymbol: "square.grid.2x2" },
    pb_glossy_chinese_red: { name: "Đỏ Vàng Phồn Hoa", colors: ["#991B1B", "#FACC15"], emoji: "🏮", sfSymbol: "square.grid.2x2" },
    pb_matcha_cream_4cut: { name: "Matcha Cream 4-Cut", colors: ["#DCF5D6", "#16A34A"], emoji: "🍵", sfSymbol: "square.grid.2x2" },
    pb_bao_thoi_su_4cut: { name: "The Locket Times 4-Cut", colors: ["#EFE6D2", "#292524"], emoji: "📰", sfSymbol: "newspaper.fill" },
    pb_nhat_bao_vn_4cut: { name: "Nhật Báo Hôm Nay 4-Cut", colors: ["#FAF5E8", "#B91C1C"], emoji: "🗞️", sfSymbol: "newspaper.fill" },
    pb_breaking_news_4cut: { name: "Breaking News 4-Cut", colors: ["#27272A", "#EF4444"], emoji: "📢", sfSymbol: "newspaper.fill" },
    pb_vogue_news_4cut: { name: "Daily Vogue Báo Giấy", colors: ["#F5EFE2", "#7C5E36"], emoji: "📜", sfSymbol: "newspaper.fill" },
    pb_bao_trang_nhat_1cut: { name: "Trang Nhất Tờ Báo", colors: ["#F4EDDC", "#B91C1C"], emoji: "🗞️", sfSymbol: "newspaper" },
    pb_nhat_bao_retro_1cut: { name: "Nhật Báo Cổ Điển 1998", colors: ["#EADBBC", "#8A3E1C"], emoji: "📰", sfSymbol: "newspaper" },
    tinh_ha_noi: { name: "Hà Nội • 29-30", colors: ["#F6EEDC", "#A82622"], emoji: "🏯", sfSymbol: "mappin.and.ellipse" },
    tinh_tphcm: { name: "TP.HCM • 59-61-72", colors: ["#F5F1E8", "#D97706"], emoji: "🏙️", sfSymbol: "mappin.and.ellipse" },
    tinh_hai_phong: { name: "Hải Phòng • 15-34", colors: ["#FAF1EB", "#C8232C"], emoji: "🌺", sfSymbol: "mappin.and.ellipse" },
    tinh_da_nang: { name: "Đà Nẵng • Hội An 43-92", colors: ["#E8F4FA", "#0284C7"], emoji: "🌉", sfSymbol: "mappin.and.ellipse" },
    tinh_hue: { name: "TP. Huế • 75", colors: ["#F3ECF9", "#6D28D9"], emoji: "🪷", sfSymbol: "mappin.and.ellipse" },
    tinh_can_tho: { name: "Cần Thơ • 65-83-95", colors: ["#E9F5EE", "#15803D"], emoji: "🛶", sfSymbol: "mappin.and.ellipse" },
    tinh_quang_ninh: { name: "Quảng Ninh • 14", colors: ["#E8F3F9", "#0F4C81"], emoji: "⛵", sfSymbol: "mappin.and.ellipse" },
    tinh_cao_bang: { name: "Cao Bằng • 11", colors: ["#EAF6F2", "#0D9488"], emoji: "💦", sfSymbol: "mappin.and.ellipse" },
    tinh_lang_son: { name: "Lạng Sơn • 12", colors: ["#EEF5EB", "#3F6212"], emoji: "⛰️", sfSymbol: "mappin.and.ellipse" },
    tinh_tuyen_quang: { name: "Tuyên Quang • Hà Giang 22-23", colors: ["#F8EEF3", "#BE185D"], emoji: "🚩", sfSymbol: "mappin.and.ellipse" },
    tinh_lao_cai: { name: "Lào Cai • Sa Pa 24-21", colors: ["#ECF3F4", "#2D6A4F"], emoji: "🏔️", sfSymbol: "mappin.and.ellipse" },
    tinh_thai_nguyen: { name: "Thái Nguyên • 20-97", colors: ["#E9F6EC", "#166534"], emoji: "🍵", sfSymbol: "mappin.and.ellipse" },
    tinh_phu_tho: { name: "Phú Thọ • 19-88-28", colors: ["#F8F1E4", "#9A3412"], emoji: "⛩️", sfSymbol: "mappin.and.ellipse" },
    tinh_bac_ninh: { name: "Bắc Ninh • 99-98", colors: ["#F7F0E0", "#92400E"], emoji: "🎶", sfSymbol: "mappin.and.ellipse" },
    tinh_hung_yen: { name: "Hưng Yên • Thái Bình 89-17", colors: ["#FAF4E2", "#A16207"], emoji: "🌾", sfSymbol: "mappin.and.ellipse" },
    tinh_ninh_binh: { name: "Ninh Bình • Nam Định 35-18-90", colors: ["#EEF3F0", "#1E5642"], emoji: "🚣", sfSymbol: "mappin.and.ellipse" },
    tinh_lai_chau: { name: "Lai Châu • 25", colors: ["#EAF2FA", "#2563EB"], emoji: "☁️", sfSymbol: "mappin.and.ellipse" },
    tinh_dien_bien: { name: "Điện Biên • 27", colors: ["#F9F3E1", "#B45309"], emoji: "🌻", sfSymbol: "mappin.and.ellipse" },
    tinh_son_la: { name: "Sơn La • 26", colors: ["#ECF6F0", "#15803D"], emoji: "🌸", sfSymbol: "mappin.and.ellipse" },
    tinh_thanh_hoa: { name: "Thanh Hóa • 36", colors: ["#EDF4EC", "#1B4332"], emoji: "🏰", sfSymbol: "mappin.and.ellipse" },
    tinh_nghe_an: { name: "Nghệ An • 37", colors: ["#F8F0F2", "#BE185D"], emoji: "🪷", sfSymbol: "mappin.and.ellipse" },
    tinh_ha_tinh: { name: "Hà Tĩnh • 38", colors: ["#EAF3FA", "#0369A1"], emoji: "🌊", sfSymbol: "mappin.and.ellipse" },
    tinh_quang_tri: { name: "Quảng Trị • Quảng Bình 74-73", colors: ["#E8F5F4", "#0F766E"], emoji: "🦇", sfSymbol: "mappin.and.ellipse" },
    tinh_quang_ngai: { name: "Quảng Ngãi • Lý Sơn 76-82", colors: ["#FCF0E4", "#EA580C"], emoji: "🌋", sfSymbol: "mappin.and.ellipse" },
    tinh_gia_lai: { name: "Gia Lai • Quy Nhơn 81-77", colors: ["#ECF5EF", "#15803D"], emoji: "🏡", sfSymbol: "mappin.and.ellipse" },
    tinh_khanh_hoa: { name: "Khánh Hòa • Nha Trang 79-85", colors: ["#E8F4FB", "#0284C7"], emoji: "🏖️", sfSymbol: "mappin.and.ellipse" },
    tinh_dak_lak: { name: "Đắk Lắk • Phú Yên 47-78", colors: ["#F2F0EB", "#78350F"], emoji: "🐘", sfSymbol: "mappin.and.ellipse" },
    tinh_lam_dong: { name: "Lâm Đồng • Đà Lạt 49-86-48", colors: ["#FAEDF2", "#BE185D"], emoji: "🌲", sfSymbol: "mappin.and.ellipse" },
    tinh_dong_nai: { name: "Đồng Nai • 60-93", colors: ["#EEF5EB", "#4D7C0F"], emoji: "🍃", sfSymbol: "mappin.and.ellipse" },
    tinh_tay_ninh: { name: "Tây Ninh • 70-62", colors: ["#ECF4F6", "#0E7490"], emoji: "⛰️", sfSymbol: "mappin.and.ellipse" },
    tinh_dong_thap: { name: "Đồng Tháp • 66-63", colors: ["#FAEEF3", "#DB2777"], emoji: "🪷", sfSymbol: "mappin.and.ellipse" },
    tinh_vinh_long: { name: "Vĩnh Long • Bến Tre 64-71-84", colors: ["#F6F0E6", "#B45309"], emoji: "🥥", sfSymbol: "mappin.and.ellipse" },
    tinh_an_giang: { name: "An Giang • Phú Quốc 67-68", colors: ["#FCF0E4", "#EA580C"], emoji: "🏝️", sfSymbol: "mappin.and.ellipse" },
    tinh_ca_mau: { name: "Cà Mau • 69-94", colors: ["#E8F3F8", "#0369A1"], emoji: "🚢", sfSymbol: "mappin.and.ellipse" }
};
const nmFrameIds = Object.keys(nmFrameMeta);

const v2FilterSpecs = [
    // Tính Năng Locket (Special FX)
    ["clock_weekday_overlay", "Giờ & Thứ Trên Ảnh", "#1E3A8A", "#38BDF8", "clock.fill", "🕒"],
    ["portrait_bokeh", "Xóa Phông Chân Dung", "#7C2D12", "#F59E0B", "camera.aperture", "📸"],
    ["cctv_camera", "Camera An Ninh CCTV", "#064E3B", "#10B981", "video.fill", "📹"],
    ["triple_clone", "Phân Thân 3 Bóng", "#4C1D95", "#EC4899", "sparkles", "👥"],
    // Meme Giải Trí (AI)
    ["ai_cong_chua_phong_tro", "Công Chúa Phòng Trọ", "#BE185D", "#F9A8D4", "crown.fill", "👸"],
    ["ai_hoang_tu_ktx", "Hoàng Tử KTX", "#1D4ED8", "#60A5FA", "crown.fill", "🤴"],
    ["ai_lop_truong", "Lốp Trưởng", "#0F766E", "#2DD4BF", "circle.circle.fill", "🛞"],
    ["ai_di_phu_ho", "Đi Phụ Hồ", "#B45309", "#FBBF24", "hammer.fill", "🧱"],
    ["ai_ve_que_nuoi_ca", "Về Quê Nuôi Cá", "#15803D", "#4ADE80", "leaf.fill", "🐟"],
    // Trend Hot Mạng Xã Hội (AI)
    ["ai_figure_1_7", "Mô Hình Figure 1/7", "#EA580C", "#FDBA74", "cube.fill", "🗿"],
    ["ai_action_figure_box", "Hộp Action Figure", "#0284C7", "#38BDF8", "shippingbox.fill", "📦"],
    ["ai_lego_figure", "Nhân Vật LEGO", "#D97706", "#FDE047", "square.grid.2x2", "🧱"],
    ["ai_cartoon_3d", "Hoạt Hình 3D", "#7E22CE", "#C084FC", "sparkles", "🎨"],
    ["ai_polaroid_string", "Polaroid Treo Dây", "#9A3412", "#FB923C", "photo.on.rectangle", "🖼️"],
    // Nghề Nghiệp & Shipper (AI)
    ["ai_shipper_giao_hang", "Shipper Giao Hàng", "#DC2626", "#FB923C", "box.truck.fill", "🛵"],
    ["ai_grab_driver", "Tài Xế Grab", "#15803D", "#22C55E", "car.fill", "🏍️"],
    ["ai_xanh_sm", "Tài Xế Xanh SM", "#0E7490", "#22D3EE", "bolt.car.fill", "🚕"],
    ["ai_bac_si", "Bác Sĩ Tận Tâm", "#0369A1", "#7DD3FC", "cross.case.fill", "🩺"],
    // Tổng Tài & Phú Bà (AI)
    ["ai_tong_tai", "Tổng Tài Bá Đạo", "#111827", "#4B5563", "briefcase.fill", "💼"],
    ["ai_phu_ba", "Phú Bà Sang Chảnh", "#78350F", "#F59E0B", "diamond.fill", "💎"],
    ["ai_thieu_gia", "Thiếu Gia Sành Điệu", "#991B1B", "#EF4444", "star.fill", "🕶️"],
    ["ai_du_thuyen", "Du Thuyền Triệu Đô", "#1E40AF", "#38BDF8", "sailboat.fill", "🛥️"],
    ["ai_old_money", "Phong Cách Old Money", "#57534E", "#D6D3D1", "crown.fill", "🥂"],
    // Xinh Lung Linh & Hóa Trang (AI)
    ["ai_makeup_idol", "Makeup Idol Hàn Quốc", "#DB2777", "#F472B6", "sparkles", "💄"],
    ["ai_trang_diem_duyen", "Trang Điểm Douyin", "#9F1239", "#FB7185", "sparkles", "🌸"],
    ["ai_doi_kieu_toc", "Thay Đổi Kiểu Tóc", "#7C3AED", "#A78BFA", "scissors", "💇"],
    ["ai_doi_mau_toc", "Thay Đổi Màu Tóc", "#0D9488", "#5EEAD4", "paintpalette.fill", "🎨"],
    ["ai_cosplay_wibu", "Cosplay Wibu", "#4338CA", "#818CF8", "wand.and.stars", "🎭"],
    ["ai_hau_gai", "Trang Phục Hầu Gái", "#1E293B", "#F43F5E", "heart.fill", "🎀"],
    ["ai_hoang_thuong", "Hoàng Thượng", "#B45309", "#FDE047", "crown.fill", "🐉"],
    ["ai_idol_kpop", "Idol KPOP", "#9333EA", "#F472B6", "music.note", "🎤"],
    ["ai_mua_xuan", "Mùa Xuân", "#EC4899", "#FBCFE8", "sparkles", "🌸"],
    ["ai_mua_he", "Mùa Hè", "#0284C7", "#7DD3FC", "sun.max.fill", "☀️"],
    ["ai_mua_thu", "Mùa Thu", "#EA580C", "#FDBA74", "leaf.fill", "🍁"],
    ["ai_mua_dong", "Mùa Đông", "#1D4ED8", "#DBEAFE", "snowflake", "❄️"],
    ["ai_masterchef", "MasterChef", "#334155", "#F8FAFC", "flame.fill", "👨‍🍳"],
    ["ai_csgt", "CSGT", "#CA8A04", "#FEF08A", "shield.fill", "👮"],
    ["nm_faker", "Faker", "#111115", "#DC2626", "crown.fill", "🏆"],
    ["nm_mona_lisa", "Mona Lisa", "#926622", "#FACC15", "photo.artframe", "🖼️"],
    // Hiệu Ứng Méo Mặt & Hài Hước (0-AI)
    ["warp_big_head", "Đầu To Khổng Lồ", "#2563EB", "#60A5FA", "face.smiling", "🤯"],
    ["warp_tiny_face", "Mặt Nhỏ Tí Hon", "#7C3AED", "#C084FC", "face.smiling", "🤏"],
    ["warp_alien_vline", "Mặt Dài V-Line Alien", "#059669", "#34D399", "sparkles", "👽"],
    ["warp_hamster", "Má Phính Hamster", "#D97706", "#FBBF24", "face.smiling", "🐹"],
    ["warp_bug_eyes", "Mắt Trố Cá Vàng", "#DC2626", "#F87171", "eye.fill", "👀"],
    ["warp_wide_mouth", "Miệng Rộng Ngoác", "#DB2777", "#F472B6", "mouth.fill", "👄"],
    ["warp_chubby", "Mặt Phệ Béo Ú", "#EA580C", "#FDBA74", "face.smiling", "🐷"],
    ["warp_gigachad", "Mặt Vuông GigaChad", "#334155", "#94A3B8", "square.fill", "🗿"],
    ["warp_swirl", "Mặt Xoắn Ốc", "#4F46E5", "#38BDF8", "tornado", "🌀"],
    ["warp_melt", "Mặt Tan Chảy", "#0D9488", "#A3E635", "drop.fill", "🫠"],
    ["warp_fisheye", "Mắt Cá 0.5x (Fisheye)", "#0369A1", "#38BDF8", "camera.aperture", "🐟"],
    ["warp_fisheye_dazz", "Dazz Fisheye Tròn", "#1E1B4B", "#EC4899", "circle.circle.fill", "👁️"],
    // Máy Ảnh Dazz Cam & Màu Film (0-AI LUT)
    ["dazz_cpm35", "Dazz CPM35", "#92400E", "#F59E0B", "camera.fill", "📷"],
    ["dazz_classic_u", "Dazz Classic U", "#1F2937", "#6B7280", "camera.fill", "📸"],
    ["dazz_fqs", "Dazz FQS", "#065F46", "#34D399", "camera.fill", "🎞️"],
    ["dazz_inst_c", "Dazz Inst C", "#9D174D", "#F472B6", "camera.fill", "🕹️"],
    ["dazz_grd", "Dazz GRD Đen Trắng", "#111827", "#D1D5DB", "camera.fill", "🖤"],
    ["lut_kodak_portra", "Kodak Portra 400", "#B45309", "#FDE68A", "camera.filters", "🎞️"],
    ["lut_fuji_superia", "Fuji Superia 200", "#047857", "#6EE7B7", "camera.filters", "📷"],
    ["lut_kodak_gold", "Kodak Gold 200", "#CA8A04", "#FEF08A", "camera.filters", "✨"],
    ["lut_cinestill_800t", "Cinestill 800T", "#1E3A8A", "#F43F5E", "camera.filters", "🌃"],
    ["lut_kodak_am", "Kodak Ấm Áp", "#9A3412", "#FDBA74", "camera.filters", "🌅"],
    ["lut_fuji_chrome", "Fuji Chrome", "#0F766E", "#99F6E4", "camera.filters", "🏞️"],
    ["lut_vintage", "Vintage Cổ Điển", "#78350F", "#D6D3D1", "camera.filters", "🕰️"],
    ["nm_nau_co_dien", "Nâu Cổ Điển", "#78441E", "#D69E5C", "camera.filters", "🤎"],
    ["nm_dem_xanh", "Đêm Xanh", "#0F172A", "#2563EB", "moon.stars.fill", "🌃"],
    ["nm_film_35mm", "Film 35mm", "#B45309", "#FBBF24", "film", "🎞️"],
    ["nm_xam_matte", "Xám Matte", "#334155", "#94A3B8", "camera.filters", "🖤"],
    // Làm Đẹp & Tone Da (0-AI LUT)
    ["lut_iphone_beauty", "Sáng Mịn Tự Nhiên", "#0284C7", "#BAE6FD", "sparkles", "✨"],
    ["lut_film_han", "Film Hàn Quốc", "#BE185D", "#FBCFE8", "sparkles", "🎀"],
    ["lut_trang_sua", "Trắng Sữa Mịn", "#9333EA", "#E9D5FF", "sparkles", "🥛"],
    ["lut_phim_nhat", "Fuji Nhật Bản", "#0F766E", "#CCFBF1", "sparkles", "🌸"],
    ["lut_hong_dao", "Hồng Đào Sữa", "#E11D48", "#FECDD3", "sparkles", "🍑"],
    ["lut_matcha", "Matcha Trong Trẻo", "#16A34A", "#BBF7D0", "sparkles", "🍵"],
    ["lut_ulzzang_pink", "Hồng Phấn Ulzzang", "#EC4899", "#FCE7F3", "sparkles", "🌷"],
    ["lut_nang_ban_mai", "Nắng Ban Mai", "#EA580C", "#FEF3C7", "sun.max.fill", "☀️"],
    ["lut_tone_lanh", "Tone Lạnh Chảnh Sả", "#2563EB", "#DBEAFE", "snowflake", "❄️"],
    ["lut_kem_bo", "Kem Bơ Creamy", "#D97706", "#FEF9C3", "sparkles", "🧁"],
];

const customFrameGroups = [
    { id: "group_weekday_depth", title: { en: "📅 Thứ Ngày & Giờ", vi: "📅 Thứ Ngày & Giờ" }, filter_ids: ["clock_weekday_overlay", "weekday_depth", "weekday_depth_en", "weekday_depth_zh", "weekday_depth_tw", "weekday_depth_ja", "weekday_depth_ko", "weekday_depth_es", "weekday_depth_fr", "weekday_depth_de"] },
    { id: "group_fx_stickers", title: { en: "🫧 Sticker & Thời Tiết Trước Mặt", vi: "🫧 Sticker & Thời Tiết Trước Mặt" }, filter_ids: ["fx_ca_cute", "fx_mua_roi", "fx_giot_nuoc", "fx_giot_nuoc_ro", "fx_bong_bong", "fx_canh_hoa", "fx_tuyet_roi", "fx_sticker_doodle", "fx_cau_vong", "fx_buom_xinh", "fx_sao_lap_lanh"] },
    { id: "group_ai_seasons", title: { en: "🍂 AI Bốn Mùa", vi: "🍂 AI Bốn Mùa" }, filter_ids: ["ai_mua_xuan", "ai_mua_he", "ai_mua_thu", "ai_mua_dong"] },
    { id: "group_retro_lut", title: { en: "📷 Máy Ảnh Retro & Màu Film", vi: "📷 Máy Ảnh Retro & Màu Film" }, filter_ids: ["cctv_camera", "dazz_cpm35", "dazz_classic_u", "dazz_fqs", "dazz_inst_c", "dazz_grd", "warp_fisheye_dazz", "warp_fisheye", "lut_kodak_portra", "lut_fuji_superia", "lut_kodak_gold", "lut_cinestill_800t", "lut_kodak_am", "lut_fuji_chrome", "lut_vintage", "nm_nau_co_dien", "nm_dem_xanh", "nm_film_35mm", "nm_xam_matte"] },
    { id: "group_beauty_lut", title: { en: "🌸 Làm Đẹp & Tone Da", vi: "🌸 Làm Đẹp & Tone Da" }, filter_ids: ["portrait_bokeh", "lut_iphone_beauty", "lut_film_han", "lut_trang_sua", "lut_phim_nhat", "lut_hong_dao", "lut_matcha", "lut_ulzzang_pink", "lut_nang_ban_mai", "lut_tone_lanh", "lut_kem_bo"] },
    { id: "group_photobooth", title: { en: "📸 Photobooth 4 Ô & Gen Z", vi: "📸 Photobooth 4 Ô & Gen Z" }, filter_ids: photoboothIds },
    { id: "group_newspaper", title: { en: "📰 Photobooth Báo Giấy", vi: "📰 Photobooth Báo Giấy" }, filter_ids: newspaperIds },
    { id: "group_tinh_thanh", title: { en: "🏛️ 34 Tỉnh Thành VN (Mới)", vi: "🏛️ 34 Tỉnh Thành VN (Mới)" }, filter_ids: tinhIds },
    { id: "group_hot_ai_3d", title: { en: "Hiệu Ứng AI 3D Hot 🔥", vi: "Hiệu Ứng AI 3D Hot 🔥" }, filter_ids: aiHotIds },
    { id: "group_meme_ai", title: { en: "😂 Meme Giải Trí", vi: "😂 Meme Giải Trí" }, filter_ids: ["ai_cong_chua_phong_tro", "ai_hoang_tu_ktx", "ai_lop_truong", "ai_di_phu_ho", "ai_ve_que_nuoi_ca"] },
    { id: "group_trend_ai", title: { en: "🔥 Trend Hot Mạng Xã Hội", vi: "🔥 Trend Hot Mạng Xã Hội" }, filter_ids: ["ai_figure_1_7", "ai_action_figure_box", "ai_lego_figure", "ai_cartoon_3d", "ai_polaroid_string"] },
    { id: "group_job_ai", title: { en: "🛵 Nghề Nghiệp & Shipper", vi: "🛵 Nghề Nghiệp & Shipper" }, filter_ids: ["ai_shipper_giao_hang", "stk_shopee_food", "ai_grab_driver", "ai_xanh_sm", "ai_bac_si", "ai_masterchef", "ai_csgt"] },
    { id: "group_boi_toan", title: { en: "🔮 Bói Toán & Quẻ Hôm Nay", vi: "🔮 Bói Toán & Quẻ Hôm Nay" }, filter_ids: ["nm_boi_do_hay_den", "nm_boi_duyen_tinh", "nm_boi_nay_nen_an_gi", "nm_boi_xem_que"] },
    { id: "group_luxury_ai", title: { en: "👑 Tổng Tài & Phú Bà", vi: "👑 Tổng Tài & Phú Bà" }, filter_ids: ["ai_tong_tai", "ai_phu_ba", "ai_thieu_gia", "ai_du_thuyen", "ai_old_money"] },
    { id: "group_beauty_ai", title: { en: "💖 Xinh Lung Linh & Hóa Trang", vi: "💖 Xinh Lung Linh & Hóa Trang" }, filter_ids: ["ai_makeup_idol", "ai_trang_diem_duyen", "ai_doi_kieu_toc", "ai_doi_mau_toc", "ai_cosplay_wibu", "ai_hau_gai", "ai_hoang_thuong", "ai_idol_kpop"] },
    { id: "group_warp_fun", title: { en: "🤪 Hiệu Ứng Méo Mặt & Mắt Cá", vi: "🤪 Hiệu Ứng Méo Mặt & Mắt Cá" }, filter_ids: ["triple_clone", "warp_fisheye", "warp_fisheye_dazz", "warp_big_head", "warp_tiny_face", "warp_alien_vline", "warp_hamster", "warp_bug_eyes", "warp_wide_mouth", "warp_chubby", "warp_gigachad", "warp_swirl", "warp_melt"] },
    { id: "group_nm_cdm", title: { en: "💬 Cư Dân Mạng Nói Gì", vi: "💬 Cư Dân Mạng Nói Gì" }, filter_ids: ["nm_son_tung_mtp", "nm_ronaldo_siuuu", "nm_phai_luon_tu_te", "nm_chi_can_mot_vet_xuoc", "nm_trend_tic_toc", "nm_ai_cho_xinh_vay", "nm_tam_cuoi_dang_dang"] },
    { id: "group_nm_khung_hot", title: { en: "🖼️ Khung Viền Hot Trend", vi: "🖼️ Khung Viền Hot Trend" }, filter_ids: ["nm_dia_than_classic", "nm_dia_than_hong", "nm_locket_camera", "nm_spotify_pc", "nm_spotify_hong", "nm_fuji_film", "nm_polaroid_vintage", "nm_soulmate", "nm_love_postcard"] },
    { id: "group_nm_trend_hot", title: { en: "🔥 Trend Hot", vi: "🔥 Trend Hot" }, filter_ids: ["nm_gay_meter", "nm_chua_som", "nm_bang_tin_khan", "nm_ve_gui_xe", "nm_vo_hoc_sinh", "nm_giao_vien_cham_bai", "nm_nhiem_vu_hom_nay", "nm_hoa_don_di_choi"] },
    { id: "group_nm_tam_trang", title: { en: "😏 Tâm Trạng & Cà Khịa", vi: "😏 Tâm Trạng & Cà Khịa" }, filter_ids: ["nm_khong_can_ai_duyet", "nm_ban_la_gi", "nm_ong_troi_that_bat_cong", "nm_yeu_giau_chu_co_phai", "nm_me_con_em_don_anh_ve"] },
    { id: "group_nm_rap_xiec", title: { en: "🤡 Rạp Xiếc Trung Ương", vi: "🤡 Rạp Xiếc Trung Ương" }, filter_ids: ["nm_meo_meme", "nm_faker", "nm_hai_trai_cay", "nm_mona_lisa"] },
    { id: "group_nm_boba", title: { en: "🎄 Giáng Sinh & Bộ Ba Bá Đạo", vi: "🎄 Giáng Sinh & Bộ Ba Bá Đạo" }, filter_ids: ["nm_giang_sinh_len_am", "nm_giang_sinh_tuan_loc", "nm_giang_sinh_selfie", "nm_ho_ho_ho", "nm_chung_minh_la_ban"] },
    { id: "group_frames", title: { en: "Khung Viền & Hot Trend 🖼️", vi: "Khung Viền & Hot Trend 🖼️" }, filter_ids: singleFrameIds }
];
const frameOnlyIds = Array.from(new Set(photoboothIds.concat(newspaperIds, tinhIds, singleFrameIds, nmFrameIds)));
const customFrameIds = [
    "nm_dia_than_classic", "dazz_cpm35", "lut_iphone_beauty", "nm_dia_than_hong", "nm_polaroid_vintage", "nm_spotify_pc",
    "lut_hong_dao", "lut_phim_nhat", "lut_matcha", "fx_tuyet_roi", "fx_cau_vong", "fx_buom_xinh",
    "nm_son_tung_mtp", "nm_bang_tin_khan", "clock_weekday_overlay", "portrait_bokeh", "cctv_camera", "triple_clone",
    "warp_fisheye", "warp_fisheye_dazz",
    "weekday_depth", "weekday_depth_en", "weekday_depth_zh", "weekday_depth_tw", "weekday_depth_ja", "weekday_depth_ko", "weekday_depth_es", "weekday_depth_fr", "weekday_depth_de",
    "warp_big_head", "ai_cong_chua_phong_tro"
].concat(aiHotIds.slice(0, 4), photoboothIds.slice(0, 4));

const NEWS_REDESIGNED_IDS = new Set([
    "pb_bao_thoi_su_4cut", "pb_nhat_bao_vn_4cut", "pb_breaking_news_4cut",
    "pb_vogue_news_4cut", "pb_bao_trang_nhat_1cut", "pb_nhat_bao_retro_1cut"
]);
const customRemoteFilters = frameOnlyIds.map(id => {
    const src = filterMetaById.get(id) || nmFrameMeta[id] || {};
    const cloudUrl = `${ghRawBase}/assets/frames/${id}.png${(id.startsWith("tinh_") || NEWS_REDESIGNED_IDS.has(id)) ? "?v=25" : ""}`;
    const is4Cut = !!(framesManifest[id] && framesManifest[id].is4Cut);
    return {
        uid: id,
        id: id,
        name: src.name || id,
        prompt: id,
        style: src.style || "cutout",
        type: "normal",
        filterType: src.filterType || "normal",
        overlay: true,
        imageUrl: cloudUrl,
        iconUrl: cloudUrl,
        overlayImageUrl: cloudUrl,
        overlayImageURL: cloudUrl,
        tintColor: src.tintColor || (is4Cut ? "#FFD6E0" : "#93C5FD"),
        colors: Array.isArray(src.colors) && src.colors.length ? src.colors : (is4Cut ? ["#FFD6E0", "#FFE4EC"] : ["#60A5FA", "#F472B6"]),
        captureButtonColors: Array.isArray(src.captureButtonColors) && src.captureButtonColors.length ? src.captureButtonColors : (is4Cut ? ["#FFD6E0", "#FFE4EC"] : ["#60A5FA", "#F472B6"]),
        icon: {
            url: cloudUrl,
            iconUrl: cloudUrl,
            remoteImage: cloudUrl,
            sfSymbol: (src.icon && src.icon.sfSymbol) || (is4Cut ? "square.grid.2x2" : "photo.on.rectangle"),
            symbol: (src.icon && src.icon.symbol) || (is4Cut ? "square.grid.2x2" : "photo.on.rectangle"),
            emoji: (src.icon && src.icon.emoji) || (is4Cut ? "📸" : "🖼️")
        },
        outputUrl: null,
        productUrl: null,
        textColor: src.textColor || "#FFFFFF",
        referenceImages: []
    };
});
const compactFrames = customRemoteFilters.map(rf => [
    rf.id,
    rf.name,
    rf.colors[0],
    rf.colors[1],
    (framesManifest[rf.id] && framesManifest[rf.id].is4Cut) ? 1 : 0
]);
const knownBaseIds = [];
for (const s of dvOverlays.slice(0, 3)) {
    for (const it of (s.items || [])) {
        if (it && it.overlay_id && !knownBaseIds.includes(it.overlay_id)) knownBaseIds.push(it.overlay_id);
    }
}
for (const extraId of ["caption:locket_count", "caption:be_mine", "caption:happy_weekend"]) {
    if (!knownBaseIds.includes(extraId)) knownBaseIds.push(extraId);
}

// Fallback Filter config chỉ gồm các Filter chính chủ của Locket (phòng khi Firebase trả NO_CHANGE nên không có liveFilterCfg)
const nativeGroups = (dvFilterCfg.sheet_filters || []).filter(g => !["group_hot_ai_3d", "group_dazz_lut", "group_photobooth", "group_frames"].includes(g.id));
const nativeIds = [];
for (const g of nativeGroups) {
    for (const id of (g.filter_ids || [])) {
        if (!nativeIds.includes(id)) nativeIds.push(id);
    }
}
const fallbackFilterCfg = {
    allows_custom_filters: true,
    allowsCustomFilters: true,
    show_filter_button: true,
    showFilterButton: true,
    sheet_enabled: true,
    sheetEnabled: true,
    open_sheet_immediately: false,
    openSheetImmediately: false,
    reference_image_attachment_enabled: true,
    referenceImageAttachmentEnabled: true,
    sheet_filters: nativeGroups,
    filter_groups: dvFilterCfg.filter_groups || [],
    picker_filters: nativeIds,
    remote_filters: []
};

// Không ghi đè cứng overlay_items, camera_filter_config & feature_gates để giữ nguyên 100%
// Caption ngày lễ mới nhất, Filter chính chủ, VÀ TOÀN BỘ feature_gates native của Locket 2.74.0.
// (feature_gates được MERGE động trong runtime script phía dưới — KHÔNG ghi đè bằng snapshot cũ,
//  nếu không sẽ nuốt mất các gate mới như camera_roll_video / photo_library_video / Dazz Cam.)
delete baseRcEntries["overlay_items"];
delete baseRcEntries["camera_filter_config"];
delete baseRcEntries["feature_gates"];
delete baseRcEntries["feature_gates_override"];
// Danh sách gate Gold cần ÉP BẬT, merge lên trên feature_gates LIVE của server (không xoá gate nào).
// Chỉ gồm các gate THẬT mà binary Locket 2.74.0 đọc (đã đối chiếu RC gốc) — bỏ các tên bịa.
const TOMMM_FORCE_GATES = [
    "app_icon_picker", "camera_roll", "camera_roll_video", "camera_roll_video_30s", "camera_roll_video_60s", "camera_roll_video_upload",
    "photo_library_video", "can_upload_30s_video", "can_record_30s_video", "can_upload_60s_video", "can_record_60s_video",
    "video", "video_30s", "video_60s", "longer_video", "longer_video_30s", "longer_video_60s", "extended_video_30s", "extended_video_60s", "camera_viewfinder_controls",
    "camera_timer", "self_timer", "timer", "countdown_timer", "camera_countdown",
    "cameras", "camera_picker", "camera_switcher", "camera_selector", "camera_effects", "camera_fx",
    "camera_style", "camera_styles", "camera_styles_enabled", "camera_presets_enabled", "camera_lenses_enabled",
    "liquid_glass", "liquid_glass_navigation", "liquid_glass_camera", "camera_v2", "new_camera_ui", "camera_redesign", "redesigned_camera",
    "camera_controls_v2", "new_camera_controls", "camera_toolbar_v2", "viewfinder_v2", "camera_hud_v2", "capture_controls_v2",
    "dazz", "dazz_presets", "camera_styles_v2", "camera_looks", "looks", "look_picker", "create_look", "ai_looks", "film_simulations",
    "zoom_pill", "camera_zoom_pill", "zoom_controls", "camera_zoom_controls", "multi_lens_zoom", "optical_zoom", "zoom_presets", "zoom_selector", "camera_zoom_v2", "lens_switcher", "camera_sheet_v2",
    "camera_filter_v2", "camera_filter_sheet", "camera_filter_sheet_selection", "reference_image_attachment",
    "face_effects", "camera_effects_v2", "ai_camera_effects", "selfie_filters", "beauty_filters", "ar_effects",
    "create_ai_filter", "custom_ai_filters", "filter_looks", "user_filters", "multi_lens_picker", "lens_picker",
    "camera_lens_picker", "camera_top_bar_v2", "camera_bottom_bar_v2", "camera_layout_v2", "camera_viewfinder_v2", "camera_controls_redesign",
    "camera_chrome_v2", "camera_overlay_v2", "camera_screen_v2", "camera_view_v2", "camera_interface_v2", "capture_ui_v2", "capture_toolbar_v2",
    "capture_view_v2", "shutter_timer", "camera_timer_ui", "self_timer_button", "timer_picker", "zoom_pill_v2", "bottom_zoom_pill", "segmented_zoom",
    "effects_button_v2", "camera_effects_button", "effects_v2", "camera_looks_v2", "looks_v2", "create_look_v2", "custom_looks", "user_looks", "look_creation", "face_effects_v2", "filter_button_v2", "filters_v2", "camera_filters_v2", "effects_picker",
    "vintage_cameras", "digital_cameras", "instant_cameras", "special_cameras", "locket_cameras", "retro_cam",
    "capture_modes", "capture_styles", "live_camera_filters", "dazz_camera",
    "point_and_shoot", "disposable", "vhs", "noir", "fisheye", "daydream", "bubblegum", "lofi", "atlas_35mm", "home_movie", "golden_hour", "laptop",
    "digicam", "retro_camera", "retro_cameras", "film_camera", "film_cameras", "retro", "film", "vintage", "instant",
    "camera_lenses", "lenses", "camera_modes", "dazz_cam", "vintage_camera",
    "camera_presets", "presets", "camera_luts", "luts", "lut", "camera_styles",
    "analog_camera", "disposable_camera", "film_presets", "live_filters", "realtime_filters",
    "camera_lut_picker", "lut_picker", "color_filters",
    "camera_zoom", "zoom",
    "camera_filter_sheet", "camera_filters", "camera_filter", "filter", "filters",
    "photo_filters", "ai_filters", "ar_filters", "face_filters",
    "camera_filter_button", "custom_filters", "create_filter",
    "holiday_effects", "holiday_filters", "camera_theme",
    "locket_views", "long_captions", "remove_ads", "priority_support",
    "custom_widget_frames", "streak_recovery", "streak_reminders",
    "profile_badge", "gold_badge", "locket_gold_badge", "user_badge", "badge", "unlimited_friends",
    "reply_moment_photo", "reply_moment_video", "reply_prototype", "history_activity_reply",
    "moment_reply", "reply_with_photo", "reply_with_video", "reply_with_camera",
    "private_moment", "private_moments", "conversations", "chat_video", "chat_photo", "chat_media"
];
baseRcEntries["overlay_dynamic_captions"] = JSON.stringify([
    "standard", "poll", "color_palette", "review", "quote", "breaking_news",
    "music", "location", "weather", "time", "streak", "star_sign",
    "party_time", "locket_count", "good_morning", "goodnight", "ootd", "miss_you",
    "custom", "halloween_2026"
]);
baseRcEntries["show_filter_button"] = "true";
baseRcEntries["camera_filters_enabled"] = "true";
baseRcEntries["ai_filters_enabled"] = "true";
baseRcEntries["camera_filter_button_enabled"] = "true";
baseRcEntries["allows_custom_filters"] = "true";

const locketRcJs = `// Tommm1207 Private - Firebase Remote Config (Tự động giữ Caption ngày lễ mới & Filter chính chủ Locket + Gộp bộ Caption mở rộng)
(function() {
var RC_VER = "126";
var rcFinished = false;
function finishOnce(res) {
    if (rcFinished) return;
    rcFinished = true;
    try { $done(res || {}); } catch (_) {}
}
function postRcDebugAndFinish(debugObj, finalRes) {
    if (typeof $httpClient !== "undefined" && debugObj) {
        var dbgTimer = typeof setTimeout !== "undefined" ? setTimeout(function () { finishOnce(finalRes); }, 250) : null;
        try {
            $httpClient.post({
                url: "https://locket-tommm-studio.khoinguyennguyen85.workers.dev/studio/rc-camera-debug",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(debugObj)
            }, function () {
                if (dbgTimer && typeof clearTimeout !== "undefined") clearTimeout(dbgTimer);
                finishOnce(finalRes);
            });
            return;
        } catch (_) {
            if (dbgTimer && typeof clearTimeout !== "undefined") clearTimeout(dbgTimer);
        }
    }
    finishOnce(finalRes);
}
function writeRcStore(v, k) {
    try { if (typeof $persistentStore !== "undefined") $persistentStore.write(String(v), k); } catch (_) {}
}
var obj = {};
try { obj = JSON.parse($response.body || "{}"); } catch (_) { obj = {}; }
if (!obj || typeof obj !== "object") obj = {};
var rawState = String(obj.state || "");
var hasLiveEntries = !!(obj.entries && typeof obj.entries === "object" && Object.keys(obj.entries).length > 10);

// CRITICAL GOLDEN RULE: Never wipe Remote Config on NO_CHANGE or empty entries!
if (!hasLiveEntries || rawState === "NO_CHANGE") {
    postRcDebugAndFinish({
        rcVer: RC_VER,
        rawState: rawState,
        hasLiveEntries: hasLiveEntries,
        entryKeysCount: (obj.entries && typeof obj.entries === "object") ? Object.keys(obj.entries).length : 0
    }, {});
    return;
}
obj.state = "UPDATE";
obj.entries = obj.entries || {};

// 1. Lưu lại overlay_items và camera_filter_config CHÍNH CHỦ mới nhất từ server Locket (không ghi cache thừa vào $persistentStore)
var liveOverlayItems = [];
try {
    if (obj.entries["overlay_items"]) liveOverlayItems = JSON.parse(obj.entries["overlay_items"]);
} catch (_) { liveOverlayItems = []; }

var liveFilterCfg = null;
try {
    if (obj.entries["camera_filter_config"]) liveFilterCfg = JSON.parse(obj.entries["camera_filter_config"]);
} catch (_) { liveFilterCfg = null; }

// 2. Áp dụng toàn bộ cấu hình Locket Gold (Video 45s, Rollcall Strip, Tắt quảng cáo, Popup chào mừng Tommm)
try {
    var liveStreak = JSON.parse(obj.entries["streak_config"] || "{}");
    liveStreak.minimum_recovery_count = 0;
    liveStreak.minimum_display_count = 0;
    obj.entries["streak_config"] = JSON.stringify(liveStreak);
} catch (_) {}

// 2b. MERGE feature_gates: GIỮ NGUYÊN toàn bộ gate native mà server Locket trả về,
// tự động bật các gate dương tính (timer/zoom/preset/lut/dazz/retro/lens) + ép bật TOMMM_FORCE_GATES.
var TOMMM_FORCE_GATES = ${JSON.stringify(TOMMM_FORCE_GATES)};
var liveGates = {};
try { liveGates = JSON.parse(obj.entries["feature_gates"] || "{}"); } catch (_) { liveGates = {}; }
if (!liveGates || typeof liveGates !== "object") liveGates = {};
var rcDiagAllKeys = Object.keys(obj.entries || {}).sort();
var rcDiagGatesBefore = JSON.parse(JSON.stringify(liveGates));
var rcDiagUpsellBefore = {};
try { rcDiagUpsellBefore = JSON.parse(obj.entries["upsell_features"] || "{}"); } catch (_) { rcDiagUpsellBefore = {}; }
var rcDiagInteresting = {};
for (var di = 0; di < rcDiagAllKeys.length; di++) {
    var dk0 = rcDiagAllKeys[di];
    if (dk0 === "camera_filter_config" || dk0 === "overlay_items" || dk0 === "feature_gates" || dk0 === "upsell_features") continue;
    if (/^(flag_|android_flag_|v2_refresh|navigation|liquid|beta|testflight|join_testflight|debug|purchases|zoom|camera|dazz|film|retro|lens|style|preset|live_photos|feature_gates_override|capture_classification|overlays_config|overlays_v2_config|paywall_config|reply|chat|conversation|private_moment|messages|history_activity)/i.test(dk0)) {
        rcDiagInteresting[dk0] = String(obj.entries[dk0] || "").slice(0, 360);
    }
}
for (var gk in liveGates) {
    if (Object.prototype.hasOwnProperty.call(liveGates, gk) && !/disable|legacy|hide|kill|block|deprecat|suppress|ads|ad_|sentry|debug|log|limit|upsell|paywall|require|lock/i.test(gk) && /camera|timer|zoom|countdown|dazz|digi|retro|film|lens|preset|lut|color_filter|live_filter|analog|vintage|disposable|instant|vhs|fisheye|capture_mode|capture_style|style|shader|point_and_shoot|daydream|bubblegum|lofi|noir|golden_hour|laptop|atlas|reply_moment|reply_with|moment_reply|private_moment|conversation|history_activity_reply|chat_video|chat_photo|chat_media/i.test(gk)) {
        var gv = liveGates[gk];
        if (gv === "disabled" || gv === "off" || gv === false) liveGates[gk] = "enabled";
    }
}
for (var fgi = 0; fgi < TOMMM_FORCE_GATES.length; fgi++) {
    liveGates[TOMMM_FORCE_GATES[fgi]] = "enabled";
}
obj.entries["feature_gates"] = JSON.stringify(liveGates);
try {
    var liveGatesOverride = {};
    try { liveGatesOverride = JSON.parse(obj.entries["feature_gates_override"] || "{}"); } catch (_) { liveGatesOverride = {}; }
    if (!liveGatesOverride || typeof liveGatesOverride !== "object" || Array.isArray(liveGatesOverride)) liveGatesOverride = {};
    for (var fgo = 0; fgo < TOMMM_FORCE_GATES.length; fgo++) {
        liveGatesOverride[TOMMM_FORCE_GATES[fgo]] = "enabled";
    }
    obj.entries["feature_gates_override"] = JSON.stringify(liveGatesOverride);
} catch (_) {}

// Merge động upsell_features: giữ nguyên mọi key live từ server và ép về false (tắt khóa Gold cho mọi tính năng, kể cả Dazz Cam)
var liveUpsell = {};
try { liveUpsell = JSON.parse(obj.entries["upsell_features"] || "{}"); } catch (_) { liveUpsell = {}; }
if (!liveUpsell || typeof liveUpsell !== "object" || Array.isArray(liveUpsell)) liveUpsell = {};
for (var uk in liveUpsell) {
    if (Object.prototype.hasOwnProperty.call(liveUpsell, uk)) liveUpsell[uk] = false;
}
var forceNoUpsell = [
    "app_icon_picker", "camera_roll", "camera_roll_video", "camera_theme", "locket_views", "remove_ads",
    "custom_widget_frames", "filter", "filters", "camera_filter", "camera_filters", "holiday_filters",
    "dazz_cam", "retro_cameras", "camera_presets", "camera_styles", "camera_lenses", "cameras", "lenses"
];
for (var ui = 0; ui < forceNoUpsell.length; ui++) liveUpsell[forceNoUpsell[ui]] = false;
obj.entries["upsell_features"] = JSON.stringify(liveUpsell);

// Tự động bật các key dương tính top-level nếu server trả false/disabled cho camera/timer/zoom/preset/lut/dazz/retro/lens
for (var ek in obj.entries) {
    if (Object.prototype.hasOwnProperty.call(obj.entries, ek) && !/disable|legacy|hide|kill|block|deprecat|suppress|ads|ad_|sentry|debug|log|limit|upsell|paywall|require|lock/i.test(ek) && /camera|timer|zoom|countdown|dazz|digi|retro|film|lens|preset|lut|color_filter|live_filter|analog|vintage|disposable|instant|vhs|fisheye|capture_mode|capture_style|style|shader|point_and_shoot|daydream|bubblegum|lofi|noir|golden_hour|laptop|atlas|reply_moment|reply_with|moment_reply|private_moment|conversation|history_activity_reply|chat_video|chat_photo|chat_media/i.test(ek)) {
        if (obj.entries[ek] === "false") obj.entries[ek] = "true";
        else if (obj.entries[ek] === "disabled") obj.entries[ek] = "enabled";
    }
}

// Điền default-only cho các key hạ tầng upload/storage/mic/zoom nếu server chưa trả
var TOMMM_DEFAULTS = ${JSON.stringify(defaultOnlyRcEntries)};
for (var dk in TOMMM_DEFAULTS) {
    if (Object.prototype.hasOwnProperty.call(TOMMM_DEFAULTS, dk) && typeof obj.entries[dk] === "undefined") {
        obj.entries[dk] = TOMMM_DEFAULTS[dk];
    }
}

var TOMMM_ENTRIES = ${JSON.stringify(baseRcEntries)};
Object.assign(obj.entries, TOMMM_ENTRIES);

// JSON-merge camera (chỉ giữ các key Codable đã kiểm chứng trên Locket để iOS không từ chối giải mã camera JSON)
try {
    var camObj = {};
    try { camObj = JSON.parse(obj.entries["camera"] || "{}"); } catch (_) { camObj = {}; }
    if (!camObj || typeof camObj !== "object" || Array.isArray(camObj)) camObj = {};
    Object.assign(camObj, {
        gold_max_duration: 60,
        max_duration: 60,
        ultra_wide: true,
        volume_button: true,
        flash_button: true,
        telephoto: true,
        srgb: true,
        lanczos: true,
        quality_mbps: 0.65
    });
    obj.entries["camera"] = JSON.stringify(camObj);
} catch (_) {}

try {
    var navV2 = {};
    try { navV2 = JSON.parse(obj.entries["navigation_v2_config"] || "{}"); } catch (_) { navV2 = {}; }
    if (!navV2 || typeof navV2 !== "object" || Array.isArray(navV2)) navV2 = {};
    navV2.tab_bar = true;
    navV2.nav_header = true;
    navV2.camera = true;
    obj.entries["navigation_v2_config"] = JSON.stringify(navV2);
} catch (_) {}

try {
    if (typeof obj.entries["camera_config"] === "string") {
        var camCfgObj = JSON.parse(obj.entries["camera_config"]);
        if (camCfgObj && typeof camCfgObj === "object" && !Array.isArray(camCfgObj)) {
            camCfgObj.gold_max_duration = 60;
            camCfgObj.max_duration = 60;
            obj.entries["camera_config"] = JSON.stringify(camCfgObj);
        }
    }
} catch (_) {}

try {
    var crObj = {};
    try { crObj = JSON.parse(obj.entries["camera_roll"] || "{}"); } catch (_) { crObj = {}; }
    if (!crObj || typeof crObj !== "object") crObj = {};
    delete crObj["goldMaxDuration"];
    delete crObj["videoMaxDuration"];
    delete crObj["maxDuration"];
    delete crObj["cameraRollMaxDuration"];
    delete crObj["qualityMbps"];
    Object.assign(crObj, {
        gold_max_duration: 60,
        max_duration: 60,
        video_max_duration: 60,
        trim_max_duration: 60,
        camera_roll_max_duration: 60,
        flash_button: true,
        quality_mbps: 0.6
    });
    obj.entries["camera_roll"] = JSON.stringify(crObj);
} catch (_) {}

try {
    var lpObj = {};
    try { lpObj = JSON.parse(obj.entries["live_photos"] || "{}"); } catch (_) { lpObj = {}; }
    if (!lpObj || typeof lpObj !== "object") lpObj = {};
    Object.assign(lpObj, {
        capture: true,
        video: true,
        viewing: true
    });
    obj.entries["live_photos"] = JSON.stringify(lpObj);
} catch (_) {}

// 3. Tự động lưu vĩnh viễn mọi Caption LỄ/SỰ KIỆN mới chính chủ của Locket (chỉ ghi $persistentStore khi thật sự có ID mới!)
var EXTRA_SECTIONS = ${JSON.stringify(customExtraSections)};
var BASE_FALLBACK_OVERLAYS = ${JSON.stringify(dvOverlays.slice(0, 1))};
var knownStaticIds = {};
var baseKnownList = ${JSON.stringify(knownBaseIds)};
for (var bk = 0; bk < baseKnownList.length; bk++) knownStaticIds[baseKnownList[bk]] = true;
for (var fb = 0; fb < BASE_FALLBACK_OVERLAYS.length; fb++) {
    var fbItems = BASE_FALLBACK_OVERLAYS[fb].items || [];
    for (var fi = 0; fi < fbItems.length; fi++) {
        if (fbItems[fi] && fbItems[fi].overlay_id) knownStaticIds[fbItems[fi].overlay_id] = true;
    }
}
for (var es = 0; es < EXTRA_SECTIONS.length; es++) {
    var esItems = EXTRA_SECTIONS[es].items || [];
    for (var ei = 0; ei < esItems.length; ei++) {
        if (esItems[ei] && esItems[ei].overlay_id) knownStaticIds[esItems[ei].overlay_id] = true;
    }
}

var mergedOverlays = Array.isArray(liveOverlayItems) && liveOverlayItems.length > 0 ? liveOverlayItems.slice() : BASE_FALLBACK_OVERLAYS.slice();
if (mergedOverlays.length > 0 && mergedOverlays[0]) {
    var liveGen = Array.isArray(mergedOverlays[0].items) ? mergedOverlays[0].items : [];
    var genById = {};
    for (var gi = 0; gi < liveGen.length; gi++) {
        if (liveGen[gi] && liveGen[gi].overlay_id) genById[liveGen[gi].overlay_id] = liveGen[gi];
    }
    var reqGen = [
        "caption:standard", "caption:music", "caption:poll", "caption:color_palette", "caption:review",
        "caption:quote", "caption:breaking_news", "caption:location",
        "caption:weather", "caption:time", "caption:streak", "caption:star_sign"
    ];
    var rebuiltGen = [];
    var usedGen = {};
    for (var ri = 0; ri < reqGen.length; ri++) {
        var gid = reqGen[ri];
        var cType = gid.slice(8);
        var exItem = genById[gid];
        rebuiltGen.push(exItem
            ? Object.assign({}, exItem, { sort_order: ri })
            : { overlay_id: gid, source: "local", caption: { type: cType }, sort_order: ri });
        usedGen[gid] = true;
    }
    for (var li = 0; li < liveGen.length; li++) {
        var lit = liveGen[li];
        if (lit && lit.overlay_id && !usedGen[lit.overlay_id]) {
            rebuiltGen.push(lit);
            usedGen[lit.overlay_id] = true;
        }
    }
    mergedOverlays[0] = Object.assign({}, mergedOverlays[0], { items: rebuiltGen });
}
var seenOverlayIds = {};
var archivedItems = [];
try {
    if (typeof $persistentStore !== "undefined") {
        var rawArch = $persistentStore.read("tommm_saved_official_captions");
        if (rawArch) archivedItems = JSON.parse(rawArch);
        if (!Array.isArray(archivedItems)) archivedItems = [];
    }
} catch (_) { archivedItems = []; }

var archivedIds = {};
for (var k = 0; k < archivedItems.length; k++) {
    if (archivedItems[k] && archivedItems[k].overlay_id) archivedIds[archivedItems[k].overlay_id] = true;
}

var archiveChanged = false;
for (var a = 0; a < mergedOverlays.length; a++) {
    var secItems = mergedOverlays[a].items || [];
    for (var b = 0; b < secItems.length; b++) {
        var cur = secItems[b];
        if (cur && cur.overlay_id) {
            seenOverlayIds[cur.overlay_id] = true;
            if (!knownStaticIds[cur.overlay_id] && !archivedIds[cur.overlay_id] && archivedItems.length < 250) {
                archivedIds[cur.overlay_id] = true;
                archivedItems.push(cur);
                archiveChanged = true;
            }
        }
    }
}
if (archiveChanged && typeof $persistentStore !== "undefined") {
    try { $persistentStore.write(JSON.stringify(archivedItems), "tommm_saved_official_captions"); } catch (_) {}
}

// Khôi phục lại các Caption chính chủ đã lưu từ các dịp trước (nếu Locket vừa gỡ khỏi server)
var restoredItems = [];
for (var r = 0; r < archivedItems.length; r++) {
    var ar = archivedItems[r];
    if (ar && ar.overlay_id && !seenOverlayIds[ar.overlay_id]) {
        seenOverlayIds[ar.overlay_id] = true;
        restoredItems.push(ar);
    }
}
if (restoredItems.length > 0) {
    mergedOverlays.push({ section: "⭐ Đã Lưu Tự Động (Locket)", items: restoredItems });
}

for (var i = 0; i < EXTRA_SECTIONS.length; i++) {
    var secObj = EXTRA_SECTIONS[i];
    var rawItems = secObj.items || [];
    var isMusicSec = !!(secObj.section && secObj.section.indexOf("Phát Nhạc") !== -1);
    if (isMusicSec) {
        var formatRcTrackLabel = function(t, a, maxLen) {
            var ts = String(t || "").trim();
            var as = String(a || "").trim();
            var comb = ts;
            if (as && ts.indexOf(" - ") === -1 && ts.indexOf(" – ") === -1 && ts.toLowerCase().indexOf(as.toLowerCase()) === -1) {
                comb = ts + " - " + as;
            }
            if (comb.length <= maxLen) return comb;
            var cut = comb.slice(0, maxLen - 1);
            var sp = cut.lastIndexOf(" ");
            if (sp >= Math.floor(maxLen * 0.55)) cut = cut.slice(0, sp);
            return cut.replace(/[\\s(\\[\\-–•,|/]+$/, "").trim() + "…";
        };
        var VINYL_ICON_DEF = "https://tommm1207.github.io/locket-tommm-studio/assets/captions_anim/vinyl_disc_icon.gif";
        var readValidTrack = function (storeKey) {
            try {
                if (typeof $persistentStore === "undefined") return null;
                var raw = $persistentStore.read(storeKey);
                if (!raw) return null;
                var obj = JSON.parse(raw);
                if (obj && obj.title && (!obj.ts || (Date.now() - obj.ts) < 2700000)) return obj;
            } catch (_) {}
            return null;
        };
        // Đồng bộ CÙNG bộ key với ytMusicJs (saveTrackStores) -> picker hiện trùng với lúc đăng.
        var latestTr = readValidTrack("tommm_yt_now_playing"); // Đĩa than = mới nhất mọi nguồn
        var spTr = readValidTrack("tommm_sp_now_playing");     // ô Spotify = chỉ Spotify
        // ô YT / Apple Music = bài mới nhất giữa yt_only & am_only (KHÔNG trộn Spotify)
        var ytOnlyTr = readValidTrack("tommm_yt_only");
        var amOnlyTr = readValidTrack("tommm_am_only");
        var amTr = null;
        if (ytOnlyTr && amOnlyTr) {
            amTr = (Number(ytOnlyTr.ts || 0) >= Number(amOnlyTr.ts || 0)) ? ytOnlyTr : amOnlyTr;
        } else {
            amTr = ytOnlyTr || amOnlyTr;
        }
        // Fallback tương thích ngược khi các key mới còn trống (script cũ chưa ghi)
        if (!spTr && latestTr && (latestTr.platform === "spotify" || latestTr.spotifyId)) spTr = latestTr;
        if (!amTr && latestTr && !(latestTr.platform === "spotify" || latestTr.spotifyId)) amTr = latestTr;

        var spColors = (spTr && Array.isArray(spTr.colors) && spTr.colors.length >= 2) ? spTr.colors.slice(0, 2) : ["#14532D", "#166534"];
        var spIcon = (spTr && spTr.artworkUrl) ? { type: "image", data: spTr.artworkUrl, source: "url" } : { type: "sf_symbol", data: "headphones" };
        var spText = spTr ? formatRcTrackLabel(spTr.title, spTr.artist, 72) : "Spotify • Tự gắn bài đang nghe";

        var amColors = (amTr && Array.isArray(amTr.colors) && amTr.colors.length >= 2) ? amTr.colors.slice(0, 2) : ["#991B1B", "#DC2626"];
        var amIcon = (amTr && amTr.artworkUrl) ? { type: "image", data: amTr.artworkUrl, source: "url" } : { type: "sf_symbol", data: "waveform" };
        var amText = amTr ? formatRcTrackLabel(amTr.title, amTr.artist, 72) : "YT / Apple Music • Tự gắn bài đang nghe";

        var WORKER_VINYL_BG = "https://locket-tommm-studio.khoinguyennguyen85.workers.dev/studio/vinyl-bg.gif";
        var spC0 = String(spColors[0] || "#14532D").replace(/[^0-9a-fA-F]/g, "") || "14532D";
        var spC1 = String(spColors[1] || "#166534").replace(/[^0-9a-fA-F]/g, "") || "166534";
        var spBg = {
            colors: spColors,
            image: { type: "image", data: WORKER_VINYL_BG + "?c0=" + spC0 + "&c1=" + spC1 + "&mode=peek&v=5", source: "url" }
        };
        var amC0 = String(amColors[0] || "#991B1B").replace(/[^0-9a-fA-F]/g, "") || "991B1B";
        var amC1 = String(amColors[1] || "#DC2626").replace(/[^0-9a-fA-F]/g, "") || "DC2626";
        var amBg = {
            colors: amColors,
            image: { type: "image", data: WORKER_VINYL_BG + "?c0=" + amC0 + "&c1=" + amC1 + "&mode=peek&v=5", source: "url" }
        };

        rawItems = [
            {
                overlay_id: "caption:sp_now_playing",
                source: "remote",
                caption: {
                    type: "static_content",
                    text: spText,
                    max_lines: 1,
                    text_color: "#FFFFFF",
                    icon: spIcon,
                    background: spBg
                }
            },
            {
                overlay_id: "caption:yt_now_playing",
                source: "remote",
                caption: {
                    type: "static_content",
                    text: amText,
                    max_lines: 1,
                    text_color: "#FFFFFF",
                    icon: amIcon,
                    background: amBg
                }
            }
        ].concat(rawItems);
    }
    var cleanItems = [];
    for (var j = 0; j < rawItems.length; j++) {
        var it = rawItems[j];
        if (it && it.overlay_id && !seenOverlayIds[it.overlay_id]) {
            seenOverlayIds[it.overlay_id] = true;
            cleanItems.push(it);
        }
    }
    if (cleanItems.length > 0) {
        if (isMusicSec && mergedOverlays.length >= 1) {
            mergedOverlays.splice(1, 0, { section: secObj.section, items: cleanItems });
        } else {
            mergedOverlays.push({ section: secObj.section, items: cleanItems });
        }
    }
}
obj.entries["overlay_items"] = JSON.stringify(mergedOverlays);

// 4. Luôn bật nút AI / Filter CHÍNH CHỦ của Locket + AI 3D Hot (FLUX.2) + Dazz Cam & LUT (0ms) + Khung Viền & Photobooth 4 ô
var ASSETS_BASE = "https://tommm1207.github.io/locket-tommm-studio/assets/";
var ABASE = ASSETS_BASE + "ai/";
var FBASE = ASSETS_BASE + "frames/";
var F2BASE = ASSETS_BASE + "filters_v2/";
var CUSTOM_FRAME_GROUPS = ${JSON.stringify(customFrameGroups)};
var CUSTOM_FRAME_IDS = ${JSON.stringify(customFrameIds)};
var CUSTOM_AI_SPECS = ${JSON.stringify(compactAiFilters)};
var CUSTOM_LUT_SPECS = ${JSON.stringify(compactLutFilters)};
var CUSTOM_FRAME_SPECS = ${JSON.stringify(compactFrames)};
var CUSTOM_V2_SPECS = ${JSON.stringify(v2FilterSpecs)};
var CUSTOM_REMOTE_FILTERS = [];
function pushCustomFilter(id, name, c0, c1, fUrl, sfSym, emoji) {
    CUSTOM_REMOTE_FILTERS.push({
        uid: id,
        id: id,
        name: name,
        prompt: id,
        style: "cutout",
        type: "normal",
        filterType: "normal",
        overlay: true,
        imageUrl: fUrl,
        iconUrl: fUrl,
        overlayImageUrl: fUrl,
        overlayImageURL: fUrl,
        tintColor: c0,
        colors: [c0, c1],
        captureButtonColors: [c0, c1],
        icon: {
            url: fUrl,
            iconUrl: fUrl,
            remoteImage: fUrl,
            sfSymbol: sfSym,
            symbol: sfSym,
            emoji: emoji
        },
        outputUrl: null,
        productUrl: null,
        textColor: "#FFFFFF",
        referenceImages: [],
        requires_gold: false,
        requiresGold: false,
        is_gold: false,
        isGold: false,
        unlocked: true,
        is_unlocked: true,
        isUnlocked: true,
        free: true,
        allowsTryFilter: true,
        allows_try_filter: true,
        tryButtonEnabled: true,
        try_button_enabled: true
    });
}
for (var ca = 0; ca < CUSTOM_AI_SPECS.length; ca++) {
    var ap = CUSTOM_AI_SPECS[ca];
    pushCustomFilter(ap[0], ap[1], ap[2], ap[3], ABASE + ap[0] + ".png", "sparkles", ap[4]);
}
for (var cl = 0; cl < CUSTOM_LUT_SPECS.length; cl++) {
    var lp = CUSTOM_LUT_SPECS[cl];
    pushCustomFilter(lp[0], lp[1], lp[2], lp[3], ASSETS_BASE + lp[5], "camera.filters", lp[4]);
}
for (var cf = 0; cf < CUSTOM_FRAME_SPECS.length; cf++) {
    var sp = CUSTOM_FRAME_SPECS[cf];
    var is4 = sp[4] === 1;
    var cfIconUrl = (sp[0].indexOf("nm_") === 0 || sp[0].indexOf("fx_") === 0) ? (F2BASE + sp[0] + ".png?v=23") : (FBASE + sp[0] + ".png" + ((sp[0].indexOf("tinh_") === 0 || sp[0].indexOf("pb_bao_") === 0 || sp[0].indexOf("pb_nhat_bao_") === 0 || sp[0] === "pb_breaking_news_4cut" || sp[0] === "pb_vogue_news_4cut") ? "?v=25" : ""));
    pushCustomFilter(sp[0], sp[1], sp[2], sp[3], cfIconUrl, is4 ? "square.grid.2x2" : "photo.on.rectangle", is4 ? "📸" : "🖼️");
}
for (var cv = 0; cv < CUSTOM_V2_SPECS.length; cv++) {
    var vp = CUSTOM_V2_SPECS[cv];
    pushCustomFilter(vp[0], vp[1], vp[2], vp[3], F2BASE + vp[0] + ".png?v=23", vp[4], vp[5]);
}
pushCustomFilter("weekday_depth", "Thứ Sau Chủ Thể (VI)", "#243B53", "#FFFFFF", FBASE + "weekday_depth.png", "calendar", "🇻🇳");
pushCustomFilter("weekday_depth_en", "Day Depth (EN)", "#1E3A8A", "#60A5FA", FBASE + "weekday_depth_en.png?v=4", "calendar", "🇬🇧");
pushCustomFilter("weekday_depth_zh", "星期景深 (CN)", "#991B1B", "#F87171", FBASE + "weekday_depth_zh.png?v=4", "calendar", "🇨🇳");
pushCustomFilter("weekday_depth_tw", "星期景深 (TW)", "#7C2D12", "#FB923C", FBASE + "weekday_depth_tw.png?v=5", "calendar", "🇹🇼");
pushCustomFilter("weekday_depth_ja", "曜日深度 (JP)", "#9F1239", "#FDA4AF", FBASE + "weekday_depth_ja.png?v=5", "calendar", "🇯🇵");
pushCustomFilter("weekday_depth_ko", "요일 깊이 (KR)", "#1D4ED8", "#93C5FD", FBASE + "weekday_depth_ko.png?v=5", "calendar", "🇰🇷");
pushCustomFilter("weekday_depth_es", "Día Depth (ES)", "#B45309", "#FCD34D", FBASE + "weekday_depth_es.png?v=4", "calendar", "🇪🇸");
pushCustomFilter("weekday_depth_fr", "Jour Depth (FR)", "#1E40AF", "#BFDBFE", FBASE + "weekday_depth_fr.png?v=4", "calendar", "🇫🇷");
pushCustomFilter("weekday_depth_de", "Wochentag (DE)", "#78350F", "#FBBF24", FBASE + "weekday_depth_de.png?v=4", "calendar", "🇩🇪");

var activeFilterCfg = (liveFilterCfg && typeof liveFilterCfg === "object") ? JSON.parse(JSON.stringify(liveFilterCfg)) : ${JSON.stringify(fallbackFilterCfg)};
activeFilterCfg.allows_custom_filters = true;
activeFilterCfg.allowsCustomFilters = true;
activeFilterCfg.show_filter_button = true;
activeFilterCfg.showFilterButton = true;
activeFilterCfg.sheet_enabled = true;
activeFilterCfg.sheetEnabled = true;
activeFilterCfg.reference_image_attachment_enabled = true;
activeFilterCfg.referenceImageAttachmentEnabled = true;
activeFilterCfg.open_sheet_immediately = false;
activeFilterCfg.openSheetImmediately = false;
activeFilterCfg.looks_enabled = true;
activeFilterCfg.looksEnabled = true;
activeFilterCfg.create_look_enabled = true;
activeFilterCfg.createLookEnabled = true;
activeFilterCfg.inline_picker_enabled = true;
activeFilterCfg.inlinePickerEnabled = true;
activeFilterCfg.v2_enabled = true;
activeFilterCfg.v2Enabled = true;

var existingSheets = Array.isArray(activeFilterCfg.sheet_filters) ? activeFilterCfg.sheet_filters : [];
var seenGroupIds = {};
for (var g = 0; g < CUSTOM_FRAME_GROUPS.length; g++) {
    seenGroupIds[CUSTOM_FRAME_GROUPS[g].id] = true;
}
var mergedSheets = CUSTOM_FRAME_GROUPS.slice();
for (var sg = 0; sg < existingSheets.length; sg++) {
    var grp = existingSheets[sg];
    if (grp && !seenGroupIds[grp.id]) {
        if (grp.id) seenGroupIds[grp.id] = true;
        mergedSheets.push(grp);
    }
}
activeFilterCfg.sheet_filters = mergedSheets;

var existingPickers = Array.isArray(activeFilterCfg.picker_filters) ? activeFilterCfg.picker_filters : [];
var seenPickers = {};
var mergedPickers = [];
var combinedPickers = CUSTOM_FRAME_IDS.concat(existingPickers);
for (var p = 0; p < combinedPickers.length; p++) {
    var pid = combinedPickers[p];
    if (pid && !seenPickers[pid]) {
        seenPickers[pid] = true;
        mergedPickers.push(pid);
    }
}
activeFilterCfg.picker_filters = mergedPickers;

var existingRemote = Array.isArray(activeFilterCfg.remote_filters) ? activeFilterCfg.remote_filters : [];
var seenRemoteIds = {};
var mergedRemote = [];
var combinedRemote = CUSTOM_REMOTE_FILTERS.concat(existingRemote);
for (var rfIdx = 0; rfIdx < combinedRemote.length; rfIdx++) {
    var rfItem = combinedRemote[rfIdx];
    var rfId = rfItem && (rfItem.id || rfItem.uid);
    if (rfId && !seenRemoteIds[rfId]) {
        seenRemoteIds[rfId] = true;
        mergedRemote.push(rfItem);
    }
}
activeFilterCfg.remote_filters = mergedRemote;
// Chèn đầy đủ filter custom của Tommm (AI 3D, khung viền, weekday_depth, photobooth) vào camera_filter_config.
obj.entries["camera_filter_config"] = JSON.stringify(activeFilterCfg);

writeRcStore(RC_VER, "tommm_rc_applied_ver");
postRcDebugAndFinish({
    rcVer: RC_VER,
    userAgent: (typeof $request !== "undefined" && $request && $request.headers) ? ($request.headers["User-Agent"] || $request.headers["user-agent"] || "") : "",
    rawState: rawState,
    entryKeysCount: rcDiagAllKeys.length,
    entryKeys: rcDiagAllKeys,
    liveGatesBefore: rcDiagGatesBefore,
    liveUpsellBefore: rcDiagUpsellBefore,
    interestingEntries: rcDiagInteresting,
    liveFilterCfgKeys: (liveFilterCfg && typeof liveFilterCfg === "object") ? Object.keys(liveFilterCfg) : [],
    liveSheetIds: (liveFilterCfg && Array.isArray(liveFilterCfg.sheet_filters)) ? liveFilterCfg.sheet_filters.map(function (g) { return g && g.id; }) : []
}, { body: JSON.stringify(obj) });
})();
`;
fs.writeFileSync(path.join(baseDir, 'js_tommm_rc.js'), locketRcJs, 'utf8');

// =========================================================================
// 5. BUILD CLEAN Locket_Tommm_Cloud.conf (SỬ DỤNG 4 SCRIPT TÁCH RIÊNG - CHUẨN 100% ALL_IN_ONE)
// =========================================================================
const allInOnePath = path.join(dataDir, 'All_In_One.db');
const hasAllInOne = fs.existsSync(allInOnePath);
const allInOneExisting = hasAllInOne ? fs.readFileSync(allInOnePath, 'utf8') : '';
const caPassMatch = allInOneExisting.match(/ca-passphrase\s*=\s*(.+)/);
const caP12Match = allInOneExisting.match(/ca-p12\s*=\s*(.+)/);
const caPassphrase = caPassMatch ? caPassMatch[1].trim() : 'ha3p1Jdy';
const caP12 = caP12Match ? caP12Match[1].trim() : '';

function makeConf(includeP12, updateFileName) {
    var upd = updateFileName || 'Locket_Tomm.conf';
    return `#!name=Locket_Tomm
#!desc=Locket Gold Độc Lập 100% của Tomm (580+ Captions, Thứ Ngày Đa Ngôn Ngữ, Video 45s, Nhạc & AI Filter)
[General]
bypass-system = true
skip-proxy = *.local, *.crashlytics.com
tun-excluded-routes = 192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12
dns-server = 1.1.1.1, 8.8.8.8, 223.5.5.5
fallback-dns-server = 8.8.4.4, 1.0.0.1
update-url = ${ghRawBase}/${upd}

[Rule]
DOMAIN-SUFFIX,sentry.io,REJECT
DOMAIN-SUFFIX,crashlytics.com,REJECT
DOMAIN-SUFFIX,amplitude.com,REJECT
DOMAIN-SUFFIX,appsflyersdk.com,REJECT
AND,((DOMAIN,firebaseremoteconfig.googleapis.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN-SUFFIX,googlevideo.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,youtubei.googleapis.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,music.youtube.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,s.youtube.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,www.youtube.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,m.youtube.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,api.locketcamera.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,us-central1-locket-4252a.cloudfunctions.net),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,firebasestorage.googleapis.com),(PROTOCOL,UDP)),REJECT

[Header Rewrite]
http-request ^https?:\\/\\/api\\.revenuecat\\.com\\/.+\\/(receipts$|subscribers\\/?(.*?)*$) header-del x-revenuecat-etag
http-request ^https?:\\/\\/api\\.revenuecat\\.com\\/.+\\/(receipts$|subscribers\\/?(.*?)*$) header-del X-RevenueCat-ETag
http-request ^https?:\\/\\/firebaseremoteconfig\\.googleapis\\.com\\/v1\\/projects\\/locket-4252a header-del If-None-Match
http-request ^https?:\\/\\/firebaseremoteconfig\\.googleapis\\.com\\/v1\\/projects\\/locket-4252a header-del if-none-match
http-request ^https?:\\/\\/firebaseremoteconfig\\.googleapis\\.com\\/v1\\/projects\\/locket-4252a header-del Accept-Encoding
http-request ^https?:\\/\\/firebaseremoteconfig\\.googleapis\\.com\\/v1\\/projects\\/locket-4252a header-del accept-encoding
http-request ^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)\\/(?!(generateFilteredImage|generateFilter|applyFilter|createFilter|generateCaption|ai-filters)).+ header-del If-None-Match
http-request ^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)\\/(?!(generateFilteredImage|generateFilter|applyFilter|createFilter|generateCaption|ai-filters)).+ header-del if-none-match
http-request ^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)\\/(?!(generateFilteredImage|generateFilter|applyFilter|createFilter|generateCaption|ai-filters)).+ header-del Accept-Encoding
http-request ^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)\\/(?!(generateFilteredImage|generateFilter|applyFilter|createFilter|generateCaption|ai-filters)).+ header-del accept-encoding
http-request ^https:\\/\\/(spclient\\.wg\\.spotify\\.com|.*-spclient\\.spotify\\.com(:443)?)\\/user-customization-service\\/v1\\/customize$ header-del if-none-match

[URL Rewrite]
^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)\\/.*(generateFilteredImage|generateFilter|applyFilter|createFilter|createCustomFilter|generateCustomFilter|createCameraFilter|createAiFilter|generateAiFilter|createUserFilter|saveFilter|saveCustomFilter|createLook|generateLook|customFilter|customFilters|userFilters|validateFilter|checkFilter|generateCaption|ai-filters)(.*) 'https://locket-tommm-studio.khoinguyennguyen85.workers.dev/$2$3' header
^https?:\\/\\/[\\w-]+\\.googlevideo\\.com\\/(?!(dclk_video_ads|videoplayback\\?)).+&oad _ reject-200
^https?:\\/\\/(www|s)\\.youtube\\.com\\/api\\/stats\\/ads _ reject-200
^https?:\\/\\/(www|s)\\.youtube\\.com\\/(pagead|ptracking) _ reject-200
^https?:\\/\\/s\\.youtube\\.com\\/api\\/stats\\/qoe\\?adcontext _ reject-200
(^https?:\\/\\/[\\w-]+\\.googlevideo\\.com\\/(?!dclk_video_ads).+?)&ctier=L(&.+?),ctier,(.+) $1$2$3 302

[Map Local]
^https?:\\/\\/[\\w-]+\\.googlevideo\\.com\\/initplayback.+&oad 'data-type=text data="" status-code=200'

[Script]
# =====================================================================
# 1. LOCKET GOLD TOMMM CLOUD 24/7 (CHUẨN 100% FIREBASE REMOTE CONFIG SDK iOS)
# =====================================================================
tommm_gold = type=http-response, pattern=^https:\\/\\/(api\\.revenuecat\\.com|api\\.rc-backup\\.com)(:443)?\\/.+\\/(receipts|subscribers), script-path=${ghRawBase}/js_tommm_gold.js, requires-body=true, max-size=-1, timeout=60, script-update-interval=1800
tommm_del_header = type=http-request, pattern=^https:\\/\\/(api\\.revenuecat\\.com|api\\.rc-backup\\.com|firebaseremoteconfig\\.googleapis\\.com)(:443)?\\/v1\\/, script-path=${ghRawBase}/js_tommm_deleteHeader.js, timeout=60, script-update-interval=1800
tommm_rc = type=http-response, pattern=^https:\\/\\/firebaseremoteconfig\\.googleapis\\.com(:443)?\\/v1\\/projects\\/locket-4252a\\/.+, script-path=${ghRawBase}/js_tommm_rc.js, requires-body=true, max-size=-1, timeout=60, script-update-interval=1800
tommm_ai_route = type=http-request, pattern=^https:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)\\/.*(generateFilteredImage|generateFilter|applyFilter|createFilter|createCustomFilter|generateCustomFilter|createCameraFilter|createAiFilter|generateAiFilter|createUserFilter|saveFilter|saveCustomFilter|createLook|generateLook|customFilter|customFilters|userFilters|validateFilter|checkFilter|generateCaption|ai-filters), script-path=${ghRawBase}/js_tommm_ai_route.js, timeout=60, script-update-interval=1800
tommm_yt_music_post = type=http-request, pattern=^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)(?::443)?\\/.*(postMoment|createMoment), script-path=${ghRawBase}/js_tommm_yt_music.js, requires-body=true, max-size=524288, timeout=15, script-update-interval=1800
tommm_yt_music_res = type=http-response, pattern=^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)(?::443)?\\/.*(postMoment|createMoment), script-path=${ghRawBase}/js_tommm_yt_music.js, requires-body=true, max-size=524288, timeout=15, script-update-interval=1800
tommm_uid_req = type=http-request, pattern=^https:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)(?::443)?\\/(?!(generateFilteredImage|generateFilter|applyFilter|createFilter|generateCaption|ai-filters|postMoment|createMoment|changeProfileInfo)).+, script-path=${ghRawBase}/js_tommm_badge.js, timeout=60, script-update-interval=1800
tommm_badge_req = type=http-request, pattern=^https:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)(?::443)?\\/.*changeProfileInfo, script-path=${ghRawBase}/js_tommm_badge.js, requires-body=true, max-size=131072, timeout=60, script-update-interval=1800
tommm_badge_res = type=http-response, pattern=^https:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)(?::443)?\\/(?!(generateFilteredImage|generateFilter|applyFilter|createFilter|generateCaption|ai-filters)).+, script-path=${ghRawBase}/js_tommm_badge.js, requires-body=true, max-size=1048576, timeout=60, script-update-interval=1800
tommm_yt_playback = type=http-request, pattern=^https?:\\/\\/(s|www|music|m)\\.youtube\\.com\\/api\\/stats\\/(playback|watchtime|qoe), script-path=${ghRawBase}/js_tommm_yt_music.js, requires-body=false, timeout=8, script-update-interval=1800
tommm_yt_music_sniffer = type=http-request, pattern=^https?:\\/\\/(youtubei\\.googleapis\\.com|music\\.youtube\\.com)\\/youtubei\\/v1\\/(player|get_watch), script-path=${ghRawBase}/js_tommm_yt_music.js, requires-body=true, binary-body-mode=true, max-size=65536, timeout=8, script-update-interval=1800
tommm_sp_music_sniffer = type=http-request, pattern=^https?:\\/\\/(spclient\\.wg\\.spotify\\.com|[a-z0-9-]+-spclient\\.spotify\\.com(?::443)?)\\/.*(color-lyrics|canvaz|metadata\\/4\\/track|spotify(?::|%3a)track(?::|%3a)|\\/track\\/), script-path=${ghRawBase}/js_tommm_yt_music.js, requires-body=true, binary-body-mode=true, max-size=65536, timeout=8, script-update-interval=1800
tommm_am_music_sniffer = type=http-request, pattern=^https?:\\/\\/amp-api\\.music\\.apple\\.com\\/v1\\/catalog\\/[a-z]{2}\\/songs(?:\\/\\d+|\\?(?:.*&)?ids=\\d+(?:&|$)), script-path=${ghRawBase}/js_tommm_yt_music.js, requires-body=false, timeout=8, script-update-interval=1800

# =====================================================================
# 2. CÁC TIỆN ÍCH PREMIUM KHÁC (CHẠY TỪ GITHUB CỦA TOMMM 100%)
# =====================================================================
youtube.request = type=http-request,pattern=^https:\\/\\/youtubei\\.googleapis\\.com\\/youtubei\\/v1\\/(browse|next|player|reel\\/reel_watch_sequence|get_watch),requires-body=1,max-size=-1,binary-body-mode=1,engine=jsc,script-path=${ghRawBase}/js_other/youtube.response.js
youtube.response = type=http-response,pattern=^https:\\/\\/youtubei\\.googleapis\\.com\\/(youtubei\\/v1\\/(browse|next|player|search|reel\\/reel_watch_sequence|guide|account\\/get_setting|get_watch))(\\?(.*))?$,requires-body=1,max-size=-1,binary-body-mode=1,engine={{{script}}},script-path=${ghRawBase}/js_other/youtube.response.js,argument="{\\"lyricLang\\":\\"vi\\",\\"captionLang\\":\\"vi\\",\\"blockUpload\\":true,\\"blockImmersive\\":true,\\"debug\\":false}"
spotify-json = type=http-request,pattern=^https:\\/\\/(spclient\\.wg\\.spotify\\.com|.*-spclient\\.spotify\\.com(:443)?)\\/(artistview\\/v1\\/artist|album-entity-view\\/v2\\/album)\\/,requires-body=0,script-path=${ghRawBase}/js_other/spotify-json.js
spotify-proto = type=http-response,pattern=^https:\\/\\/(spclient\\.wg\\.spotify\\.com|.*-spclient\\.spotify\\.com(:443)?)\\/(bootstrap\\/v1\\/bootstrap|user-customization-service\\/v1\\/customize)$,requires-body=1,binary-body-mode=1,max-size=0,script-path=${ghRawBase}/js_other/spotify-proto.js,script-update-interval=0
SoundCloudGo+ = type=http-response,pattern=https://api-mobile.soundcloud.com/configuration/ios,requires-body=1,script-path=${ghRawBase}/js_other/SoundCloudGoPlus.js
AlightMotion = type=http-response,script-path=${ghRawBase}/js_other/AlightMotion.js,pattern=^https:\\/\\/us-central1-alight-creative\\.cloudfunctions\\.net\\/getAccountStatusAndLicenses,max-size=131072,requires-body=true,timeout=10,enable=true
PicsArt = type=http-request,pattern=^https:\\/\\/api\\.picsart\\.com\\/gw-v2\\/shop\\/subscription\\/apple\\/purchases,script-path=${ghRawBase}/js_other/PicsArt.js,requires-body=true,timeout=60
PicsArtStorages = type=http-response,pattern=^https:\\/\\/api\\.picsart\\.com\\/gw-v2\\/cloud-storage\\/v1\\/me\\/storages,script-path=${ghRawBase}/js_other/PicsArtStorages.js,requires-body=1,max-size=0
Wink = type=http-response,pattern=^https:\\/\\/api-sub\\.meitu\\.com\\/v2\\/user\\/vip_info_by_group\\.json,requires-body=1,script-path=${ghRawBase}/js_other/WinkVipCrack.js
Truecaller = type=http-response,pattern=^https:\\/\\/premium-[^.]+\.truecaller\.com\\/v\\d+\\/(subscriptions\\/status|products\\/apple)(\\?.*)?$,requires-body=1,max-size=0,script-path=${ghRawBase}/js_other/TrueCaller.js
Lightroom = type=http-response,pattern=^https:\\/\\/photos\\.adobe\\.io\\/v\\d\\/accounts,requires-body=1,max-size=0,script-path=${ghRawBase}/js_other/lightroom.js,script-update-interval=-1
Kinemaster = type=http-response,pattern=^https:\\/\\/api-account\\.kinemasters\\.com\\/v\\d\\/user\\/subscribe$,requires-body=1,max-size=0,script-path=${ghRawBase}/js_other/Kinemaster.js
Camscanner = requires-body=1,script-path=${ghRawBase}/js_other/camScanner.js,type=http-response,pattern=https:\\/\\/(api|api-cs.*)\\.intsig\\.net\\/purchase\\/cs\\/query_property\\?
BeautyPlus = type=http-response, pattern=https:\\/\\/(api\\.mr\\.pixocial\\.com\\/v1\\/manual_unlock|newbeee-api\\.beautyplus\\.com\\/api\\/v1\\/asset\\/balance), script-path=${ghRawBase}/js_other/BeautyPlus.js, requires-body=true, max-size=-1, timeout=60
iTunes = type=http-response, pattern=^https?:\\/\\/buy\\.itunes\\.apple\\.com\\/verifyReceipt$, script-path=${ghRawBase}/js_other/iTunes.js, requires-body=true, max-size=-1, timeout=60
Snow = type=http-response, pattern=^https?:\\/\\/user-snow-api\\.snow\\.me\\/v\\d\\/purchase\\/subscription\\/subscriber\\/status, script-path=${ghRawBase}/js_other/Snow.js, requires-body=true, max-size=-1, timeout=60
Meitu = type=http-response,pattern=^https?:\\/\\/(h5|api)\\.xiuxiu\\.meitu\\.com\\/v\\d\\/(h\\d\\/vip|vip|user)\\/,requires-body=1,script-path=${ghRawBase}/js_other/MeiTuXiuXiu.js

[MITM]
${includeP12 ? `ca-passphrase = ${caPassphrase}\nca-p12 = ${caP12}\n` : ''}enable = true
hostname = %APPEND%, *.googlevideo.com, youtubei.googleapis.com, music.youtube.com, m.youtube.com, www.youtube.com, s.youtube.com, -redirector*.googlevideo.com, premium*.truecaller.com, sub.store, api.revenuecat.com, firebaseremoteconfig.googleapis.com, api.rc-backup.com, us-central1-locket-4252a.cloudfunctions.net, api.locketcamera.com, buy.itunes.apple.com, spclient.wg.spotify.com, *spclient.spotify.com, amp-api.music.apple.com, api-mobile.soundcloud.com, api.picsart.com, us-central1-alight-creative.cloudfunctions.net, api-sub.meitu.com, photos.adobe.io, ap*.intsig.net, api-account.kinemasters.com, api.mr.pixocial.com, newbeee-api.beautyplus.com, user-snow-api.snow.me, h5.xiuxiu.meitu.com, api.xiuxiu.meitu.com
`;
}

fs.writeFileSync(path.join(baseDir, 'Locket_Tomm.conf'), makeConf(false, 'Locket_Tomm.conf'), 'utf8');
fs.writeFileSync(path.join(baseDir, 'Locket_Tommm_Cloud.conf'), makeConf(false, 'Locket_Tommm_Cloud.conf'), 'utf8');
if (hasAllInOne && caP12) {
    fs.writeFileSync(path.join(baseDir, 'Locket_Tomm_Private.conf'), makeConf(true, 'Locket_Tomm.conf'), 'utf8');
    fs.writeFileSync(path.join(baseDir, 'Locket_Tommm_Private.conf'), makeConf(true, 'Locket_Tommm_Cloud.conf'), 'utf8');
}

// Also generate Shadowrocket Module (.sgmodule) so users NEVER lose their CA certificate when updating!
const sgModuleContent = `#!name=Locket_Tomm
#!desc=Mở khóa Locket Gold VIP, 580+ Captions, Nhạc Spotify/YT/AM, Filter AI 3D & Tự cập nhật script — By Tomm
#!system=ios

[Rule]
DOMAIN-SUFFIX,sentry.io,REJECT
DOMAIN-SUFFIX,crashlytics.com,REJECT
DOMAIN-SUFFIX,amplitude.com,REJECT
DOMAIN-SUFFIX,appsflyersdk.com,REJECT
AND,((DOMAIN,firebaseremoteconfig.googleapis.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN-SUFFIX,googlevideo.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,youtubei.googleapis.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,music.youtube.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,s.youtube.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,www.youtube.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,m.youtube.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,api.locketcamera.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,us-central1-locket-4252a.cloudfunctions.net),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,firebasestorage.googleapis.com),(PROTOCOL,UDP)),REJECT

[Header Rewrite]
http-request ^https?:\\/\\/api\\.revenuecat\\.com\\/.+\\/(receipts$|subscribers\\/?(.*?)*$) header-del x-revenuecat-etag
http-request ^https?:\\/\\/api\\.revenuecat\\.com\\/.+\\/(receipts$|subscribers\\/?(.*?)*$) header-del X-RevenueCat-ETag
http-request ^https?:\\/\\/firebaseremoteconfig\\.googleapis\\.com\\/v1\\/projects\\/locket-4252a header-del If-None-Match
http-request ^https?:\\/\\/firebaseremoteconfig\\.googleapis\\.com\\/v1\\/projects\\/locket-4252a header-del if-none-match
http-request ^https?:\\/\\/firebaseremoteconfig\\.googleapis\\.com\\/v1\\/projects\\/locket-4252a header-del Accept-Encoding
http-request ^https?:\\/\\/firebaseremoteconfig\\.googleapis\\.com\\/v1\\/projects\\/locket-4252a header-del accept-encoding
http-request ^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)\\/(?!(generateFilteredImage|generateFilter|applyFilter|createFilter|generateCaption|ai-filters)).+ header-del If-None-Match
http-request ^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)\\/(?!(generateFilteredImage|generateFilter|applyFilter|createFilter|generateCaption|ai-filters)).+ header-del if-none-match
http-request ^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)\\/(?!(generateFilteredImage|generateFilter|applyFilter|createFilter|generateCaption|ai-filters)).+ header-del Accept-Encoding
http-request ^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)\\/(?!(generateFilteredImage|generateFilter|applyFilter|createFilter|generateCaption|ai-filters)).+ header-del accept-encoding
http-request ^https:\\/\\/(spclient\\.wg\\.spotify\\.com|.*-spclient\\.spotify\\.com(:443)?)\\/user-customization-service\\/v1\\/customize$ header-del if-none-match

[URL Rewrite]
^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)\\/.*(generateFilteredImage|generateFilter|applyFilter|createFilter|createCustomFilter|generateCustomFilter|createCameraFilter|createAiFilter|generateAiFilter|createUserFilter|saveFilter|saveCustomFilter|createLook|generateLook|customFilter|customFilters|userFilters|validateFilter|checkFilter|generateCaption|ai-filters)(.*) 'https://locket-tommm-studio.khoinguyennguyen85.workers.dev/$2$3' header
^https?:\\/\\/[\\w-]+\\.googlevideo\\.com\\/(?!(dclk_video_ads|videoplayback\\?)).+&oad _ reject-200
^https?:\\/\\/(www|s)\\.youtube\\.com\\/api\\/stats\\/ads _ reject-200
^https?:\\/\\/(www|s)\\.youtube\\.com\\/(pagead|ptracking) _ reject-200
^https?:\\/\\/s\\.youtube\\.com\\/api\\/stats\\/qoe\\?adcontext _ reject-200
(^https?:\\/\\/[\\w-]+\\.googlevideo\\.com\\/(?!dclk_video_ads).+?)&ctier=L(&.+?),ctier,(.+) $1$2$3 302

[Map Local]
^https?:\\/\\/[\\w-]+\\.googlevideo\\.com\\/initplayback.+&oad 'data-type=text data="" status-code=200'

[Script]
tommm_gold = type=http-response, pattern=^https:\\/\\/(api\\.revenuecat\\.com|api\\.rc-backup\\.com)(:443)?\\/.+\\/(receipts|subscribers), script-path=${ghRawBase}/js_tommm_gold.js, requires-body=true, max-size=-1, timeout=60, script-update-interval=1800
tommm_del_header = type=http-request, pattern=^https:\\/\\/(api\\.revenuecat\\.com|api\\.rc-backup\\.com|firebaseremoteconfig\\.googleapis\\.com)(:443)?\\/v1\\/, script-path=${ghRawBase}/js_tommm_deleteHeader.js, timeout=60, script-update-interval=1800
tommm_rc = type=http-response, pattern=^https:\\/\\/firebaseremoteconfig\\.googleapis\\.com(:443)?\\/v1\\/projects\\/locket-4252a\\/.+, script-path=${ghRawBase}/js_tommm_rc.js, requires-body=true, max-size=-1, timeout=60, script-update-interval=1800
tommm_ai_route = type=http-request, pattern=^https:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)\\/.*(generateFilteredImage|generateFilter|applyFilter|createFilter|createCustomFilter|generateCustomFilter|createCameraFilter|createAiFilter|generateAiFilter|createUserFilter|saveFilter|saveCustomFilter|createLook|generateLook|customFilter|customFilters|userFilters|validateFilter|checkFilter|generateCaption|ai-filters), script-path=${ghRawBase}/js_tommm_ai_route.js, timeout=60, script-update-interval=1800
tommm_yt_music_post = type=http-request, pattern=^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)(?::443)?\\/.*(postMoment|createMoment), script-path=${ghRawBase}/js_tommm_yt_music.js, requires-body=true, max-size=524288, timeout=15, script-update-interval=1800
tommm_yt_music_res = type=http-response, pattern=^https?:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)(?::443)?\\/.*(postMoment|createMoment), script-path=${ghRawBase}/js_tommm_yt_music.js, requires-body=true, max-size=524288, timeout=15, script-update-interval=1800
tommm_uid_req = type=http-request, pattern=^https:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)(?::443)?\\/(?!(generateFilteredImage|generateFilter|applyFilter|createFilter|generateCaption|ai-filters|postMoment|createMoment|changeProfileInfo)).+, script-path=${ghRawBase}/js_tommm_badge.js, timeout=60, script-update-interval=1800
tommm_badge_req = type=http-request, pattern=^https:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)(?::443)?\\/.*changeProfileInfo, script-path=${ghRawBase}/js_tommm_badge.js, requires-body=true, max-size=131072, timeout=60, script-update-interval=1800
tommm_badge_res = type=http-response, pattern=^https:\\/\\/(us-central1-locket-4252a\\.cloudfunctions\\.net|api\\.locketcamera\\.com)(?::443)?\\/(?!(generateFilteredImage|generateFilter|applyFilter|createFilter|generateCaption|ai-filters)).+, script-path=${ghRawBase}/js_tommm_badge.js, requires-body=true, max-size=1048576, timeout=60, script-update-interval=1800
tommm_yt_playback = type=http-request, pattern=^https?:\\/\\/(s|www|music|m)\\.youtube\\.com\\/api\\/stats\\/(playback|watchtime|qoe), script-path=${ghRawBase}/js_tommm_yt_music.js, requires-body=false, timeout=8, script-update-interval=1800
tommm_yt_music_sniffer = type=http-request, pattern=^https?:\\/\\/(youtubei\\.googleapis\\.com|music\\.youtube\\.com)\\/youtubei\\/v1\\/(player|get_watch), script-path=${ghRawBase}/js_tommm_yt_music.js, requires-body=true, binary-body-mode=true, max-size=65536, timeout=8, script-update-interval=1800
tommm_sp_music_sniffer = type=http-request, pattern=^https?:\\/\\/(spclient\\.wg\\.spotify\\.com|[a-z0-9-]+-spclient\\.spotify\\.com(?::443)?)\\/.*(color-lyrics|canvaz|metadata\\/4\\/track|spotify(?::|%3a)track(?::|%3a)|\\/track\\/), script-path=${ghRawBase}/js_tommm_yt_music.js, requires-body=true, binary-body-mode=true, max-size=65536, timeout=8, script-update-interval=1800
tommm_am_music_sniffer = type=http-request, pattern=^https?:\\/\\/amp-api\\.music\\.apple\\.com\\/v1\\/catalog\\/[a-z]{2}\\/songs(?:\\/\\d+|\\?(?:.*&)?ids=\\d+(?:&|$)), script-path=${ghRawBase}/js_tommm_yt_music.js, requires-body=false, timeout=8, script-update-interval=1800

[MITM]
hostname = %APPEND%, *.googlevideo.com, youtubei.googleapis.com, music.youtube.com, m.youtube.com, www.youtube.com, s.youtube.com, -redirector*.googlevideo.com, api.revenuecat.com, firebaseremoteconfig.googleapis.com, api.rc-backup.com, us-central1-locket-4252a.cloudfunctions.net, api.locketcamera.com, spclient.wg.spotify.com, *spclient.spotify.com, amp-api.music.apple.com
`;
fs.writeFileSync(path.join(baseDir, 'Locket_Tomm.sgmodule'), sgModuleContent, 'utf8');
fs.writeFileSync(path.join(baseDir, 'Locket_Tommm_Cloud.sgmodule'), sgModuleContent, 'utf8');

// Pure App Store Gold Basic tier (only RevenueCat Gold unlock, zero Worker/AI/custom captions/RC overrides)
const basicConfContent = `# Locket_Tomm_Basic — Locket Gold Chuẩn App Store (Nhẹ, Sạch, Không Filter/Caption Tùy Chỉnh)
[General]
bypass-system = true
skip-proxy = 192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12, localhost, *.local, captive.apple.com
tun-excluded-routes = 10.0.0.0/8, 100.64.0.0/10, 127.0.0.0/8, 169.254.0.0/16, 172.16.0.0/12, 192.0.0.0/24, 192.0.2.0/24, 192.88.99.0/24, 192.168.0.0/16, 198.18.0.0/15, 198.51.100.0/24, 203.0.113.0/24, 224.0.0.0/4, 255.255.255.255/32, 239.255.255.250/32
dns-server = system, 1.1.1.1, 8.8.8.8
fallback-dns-server = system
ipv6 = false
prefer-ipv6 = false
dns-direct-system = false
icmp-auto-reply = true
always-reject-url-rewrite = false
private-ip-answer = true
dns-direct-fallback-proxy = false
udp-policy-not-supported-behaviour = REJECT
use-local-host-item-for-proxy = false
update-url = ${ghRawBase}/Locket_Tomm_Basic.conf

[Rule]
DOMAIN-SUFFIX,sentry.io,REJECT
DOMAIN-SUFFIX,crashlytics.com,REJECT
DOMAIN-SUFFIX,amplitude.com,REJECT
DOMAIN-SUFFIX,appsflyersdk.com,REJECT
AND,((DOMAIN,api.locketcamera.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,firebasestorage.googleapis.com),(PROTOCOL,UDP)),REJECT
FINAL,DIRECT

[Header Rewrite]
http-request ^https?:\\/\\/(api|api\\.rc-backup)\\.revenuecat\\.com\\/.+\\/(receipts$|subscribers\\/?(.*?)*$) header-del x-revenuecat-etag
http-request ^https?:\\/\\/(api|api\\.rc-backup)\\.revenuecat\\.com\\/.+\\/(receipts$|subscribers\\/?(.*?)*$) header-del X-RevenueCat-ETag

[Script]
tommm_gold = type=http-response, pattern=^https:\\/\\/(api\\.revenuecat\\.com|api\\.rc-backup\\.com)(:443)?\\/.+\\/(receipts|subscribers), script-path=${ghRawBase}/js_tommm_gold.js, requires-body=true, max-size=-1, timeout=60, script-update-interval=1800
tommm_del_header = type=http-request, pattern=^https:\\/\\/(api\\.revenuecat\\.com|api\\.rc-backup\\.com)(:443)?\\/v1\\/, script-path=${ghRawBase}/js_tommm_deleteHeader.js, timeout=60, script-update-interval=1800

[MITM]
enable = true
hostname = %APPEND%, api.revenuecat.com, api.rc-backup.com
`;

const basicSgModuleContent = `#!name=Locket_Tomm_Basic
#!desc=Kích Locket Gold chuẩn App Store (Siêu nhẹ, chỉ mở khóa Gold gốc, không thêm Filter/Caption tùy chỉnh) — By Tomm
#!system=ios

[Rule]
DOMAIN-SUFFIX,sentry.io,REJECT
DOMAIN-SUFFIX,crashlytics.com,REJECT
DOMAIN-SUFFIX,amplitude.com,REJECT
DOMAIN-SUFFIX,appsflyersdk.com,REJECT
AND,((DOMAIN,api.locketcamera.com),(PROTOCOL,UDP)),REJECT
AND,((DOMAIN,firebasestorage.googleapis.com),(PROTOCOL,UDP)),REJECT

[Header Rewrite]
http-request ^https?:\\/\\/(api|api\\.rc-backup)\\.revenuecat\\.com\\/.+\\/(receipts$|subscribers\\/?(.*?)*$) header-del x-revenuecat-etag
http-request ^https?:\\/\\/(api|api\\.rc-backup)\\.revenuecat\\.com\\/.+\\/(receipts$|subscribers\\/?(.*?)*$) header-del X-RevenueCat-ETag

[Script]
tommm_gold = type=http-response, pattern=^https:\\/\\/(api\\.revenuecat\\.com|api\\.rc-backup\\.com)(:443)?\\/.+\\/(receipts|subscribers), script-path=${ghRawBase}/js_tommm_gold.js, requires-body=true, max-size=-1, timeout=60, script-update-interval=1800
tommm_del_header = type=http-request, pattern=^https:\\/\\/(api\\.revenuecat\\.com|api\\.rc-backup\\.com)(:443)?\\/v1\\/, script-path=${ghRawBase}/js_tommm_deleteHeader.js, timeout=60, script-update-interval=1800

[MITM]
hostname = %APPEND%, api.revenuecat.com, api.rc-backup.com
`;

fs.writeFileSync(path.join(baseDir, 'Locket_Tomm_Basic.conf'), basicConfContent, 'utf8');
fs.writeFileSync(path.join(baseDir, 'Locket_Tomm_Basic.sgmodule'), basicSgModuleContent, 'utf8');

console.log("Built 4 modular scripts + Basic tier:");
for (const fn of ['js_tommm_deleteHeader.js', 'js_tommm_gold.js', 'js_tommm_badge.js', 'js_tommm_rc.js', 'Locket_Tomm.conf', 'Locket_Tomm.sgmodule', 'Locket_Tommm_Cloud.conf', 'Locket_Tomm_Basic.conf', 'Locket_Tomm_Basic.sgmodule']) {
    console.log(" ", fn, "->", fs.statSync(path.join(baseDir, fn)).size, "bytes");
}
