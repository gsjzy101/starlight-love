#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
何树 & 杨桐 表白网站 · 动态数据同步 & 双口令 AES-256-GCM 加密打包脚本

功能：
1. 自动读取最新 Moect 导出的微信聊天记录 .zip（支持拖拽传参，或自动查找桌面最新 zip）
2. 自动匹配本机 Moect 最新 SQLite 解密快照，解压 zstd <voipmsg> XML，精准补全每一通语音/视频电话的时长、起止时间与去重
3. 自动合并最右历史聊天记录（zuiyou_history.json）
4. 全量动态重算：
   - 通话总时长 / 接通次数 / 通宵次数 / 最长单次通话 / 通话次数最多天 / 自然日切分最久天 / 每日曲线
   - 「爱你 / 想你 / 喜欢你 / 宝宝」语义精准统计（严格排除“我爱火鸡面”“我想睡觉”“可爱”等非表白语境）
   - 24 小时活跃星轨 / 双方消息数与字数 / 高甜随机金句池
5. 自动提取最新双方微信头像、压缩并 AES-GCM 加密语音(.mp3)与聊天图片(.webp)
6. 双口令信封加密（男女主各自输入自己的 4 位口令均能解开同一主密钥 DEK），零明文泄露
7. 支持 --push 一键 git commit & push origin main 触发 EdgeOne 自动部署

用法：
  python scripts/sync_love_data.py
  python scripts/sync_love_data.py "C:\\path\\to\\最新导出.zip" --push
"""

import argparse
import base64
import datetime
import glob
import gzip
import hashlib
import io
import json
import os
import re
import sqlite3
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter, defaultdict

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
from PIL import Image

try:
    import zstandard as zstd
except ImportError:
    moect_internal = os.environ.get("MOECT_INTERNAL_DIR", "")
    if moect_internal and os.path.isdir(moect_internal):
        sys.path.insert(0, moect_internal)
    import zstandard as zstd

REPO_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DEFAULT_CONFIG_PATH = os.environ.get("LOVE_PROFILE_CONFIG", os.path.join(REPO_DIR, "profile_config.json"))
RULES_PATH = os.path.join(os.path.dirname(__file__), "sentiment_rules.json")
VAULT_DIR = os.path.join(REPO_DIR, "public", "vault")
MEDIA_DIR = os.path.join(VAULT_DIR, "media")
PBKDF2_ITERS = 120000


def b64e(b: bytes) -> str:
    return base64.b64encode(b).decode("ascii")


def find_ffmpeg():
    moect_internal = os.environ.get("MOECT_INTERNAL_DIR", "")
    if moect_internal:
        for c in glob.glob(os.path.join(moect_internal, "imageio_ffmpeg", "binaries", "*.exe")):
            if os.path.isfile(c):
                return c
    return os.environ.get("FFMPEG_BIN", "ffmpeg")


def find_latest_zip(cfg):
    src = cfg.get("sources", {})
    glob_name = src.get("wechatZipGlob", "*_wxid_*.zip")
    search_dirs = [
        os.path.join(os.path.expanduser("~"), "Documents", "Moect", "exports"),
        src.get("defaultWechatZipDir", os.path.expanduser("~/Desktop")),
    ]
    matches = []
    for d in search_dirs:
        if d and os.path.isdir(d):
            matches.extend(glob.glob(os.path.join(d, glob_name)))
    matches = list(dict.fromkeys(matches))
    if not matches:
        raise FileNotFoundError(f"未找到匹配的聊天记录压缩包: {search_dirs}")
    matches.sort(key=os.path.getmtime, reverse=True)
    return matches[0]


def find_latest_moect_db(cfg, target_wxid):
    root = cfg.get("sources", {}).get("moectArchiveRoot", "")
    if not root or not os.path.isdir(root):
        return None
    md5 = hashlib.md5(target_wxid.encode("utf-8")).hexdigest()
    table_name = f"Msg_{md5}"
    best = None
    best_mtime = -1
    for dirpath, _, filenames in os.walk(root):
        for fn in filenames:
            if fn.startswith("message_") and fn.endswith(".db"):
                full = os.path.join(dirpath, fn)
                mtime = os.path.getmtime(full)
                try:
                    conn = sqlite3.connect(f"file:{full}?mode=ro", uri=True)
                    cur = conn.cursor()
                    cur.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table_name,))
                    exists = cur.fetchone() is not None
                    conn.close()
                    if exists and mtime > best_mtime:
                        best_mtime = mtime
                        best = (full, table_name)
                except Exception:
                    pass
    return best


def parse_call_duration(msg_txt: str) -> int:
    m = re.search(r"(\d{2}):(\d{2}):(\d{2})", msg_txt)
    if m:
        return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + int(m.group(3))
    m2 = re.search(r"(\d{2}):(\d{2})", msg_txt)
    if m2:
        return int(m2.group(1)) * 60 + int(m2.group(2))
    return 0


def load_voip_from_moect(db_info):
    if not db_info:
        return {}
    db_path, table_name = db_info
    dctx = zstd.ZstdDecompressor()
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    cur = conn.cursor()
    cur.execute(
        f'SELECT local_id, server_id, real_sender_id, create_time, message_content '
        f'FROM "{table_name}" WHERE local_type = 50 ORDER BY create_time ASC'
    )
    voip_map = {}
    for lid, sid, rsid, ct, mc in cur.fetchall():
        if isinstance(mc, bytes) and mc.startswith(b"\x28\xb5\x2f\xfd"):
            xml_str = dctx.decompress(mc).decode("utf-8", errors="replace")
        elif isinstance(mc, bytes):
            xml_str = mc.decode("utf-8", errors="replace")
        else:
            xml_str = str(mc or "")
        try:
            root = ET.fromstring(xml_str)
            inner = root.find("VoIPBubbleMsg")
            msg_txt = inner.findtext("msg", "") if inner is not None else ""
            room_type = inner.findtext("room_type", "1") if inner is not None else "1"
            msg_type = inner.findtext("msg_type", "100") if inner is not None else "100"
            roomid = inner.findtext("roomid", "") if inner is not None else ""
        except Exception:
            msg_txt, room_type, msg_type, roomid = "[音视频通话]", "1", "100", ""
        dur_sec = parse_call_duration(msg_txt)
        voip_map[str(sid)] = {
            "bubbleText": msg_txt,
            "durationSec": dur_sec,
            "roomType": "video" if room_type == "0" else "voice",
            "msgType": msg_type,
            "roomId": roomid,
            "endTs": int(ct),
            "startTs": int(ct) - dur_sec if dur_sec > 0 else int(ct),
        }
    conn.close()
    print(f"[Moect] 从快照补全了 {len(voip_map)} 条通话 XML 详情: {db_path}")
    return voip_map


def encrypt_blob(dek: bytes, raw: bytes) -> bytes:
    iv = os.urandom(12)
    ct = AESGCM(dek).encrypt(iv, raw, None)
    return iv + ct


def convert_image_to_webp(raw_bytes: bytes, max_side=1080, quality=78) -> bytes:
    im = Image.open(io.BytesIO(raw_bytes))
    if im.mode not in ("RGB", "RGBA"):
        im = im.convert("RGB")
    w, h = im.size
    if max(w, h) > max_side:
        scale = max_side / float(max(w, h))
        im = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)
    out = io.BytesIO()
    im.save(out, format="WEBP", quality=quality, method=4)
    return out.getvalue()


def convert_avatar_to_dataurl(raw_bytes: bytes) -> str:
    webp = convert_image_to_webp(raw_bytes, max_side=256, quality=84)
    return "data:image/webp;base64," + b64e(webp)


def convert_wav_to_mp3(ffmpeg_bin: str, raw_wav: bytes) -> bytes:
    with tempfile.TemporaryDirectory() as td:
        in_p = os.path.join(td, "in.wav")
        out_p = os.path.join(td, "out.mp3")
        with open(in_p, "wb") as f:
            f.write(raw_wav)
        cmd = [ffmpeg_bin, "-y", "-loglevel", "error", "-i", in_p, "-c:a", "libmp3lame", "-b:a", "64k", "-ac", "1", out_p]
        res = subprocess.run(cmd, capture_output=True)
        if res.returncode == 0 and os.path.isfile(out_p):
            with open(out_p, "rb") as f:
                return f.read()
    return raw_wav


def get_wav_duration_sec(raw_wav: bytes) -> float:
    import wave
    try:
        with wave.open(io.BytesIO(raw_wav), "rb") as wf:
            frames = wf.getnframes()
            rate = wf.getframerate()
            return round(frames / float(rate), 1) if rate else 0.0
    except Exception:
        return 0.0


def load_wechat_from_zip(zip_path: str, cfg: dict, voip_map: dict, dek: bytes, ffmpeg_bin: str):
    os.makedirs(MEDIA_DIR, exist_ok=True)
    for old in glob.glob(os.path.join(MEDIA_DIR, "*.enc")):
        os.remove(old)

    messages = []
    avatars = {"he": "", "she": ""}
    media_count = {"image": 0, "voice": 0}
    media_bytes_total = 0

    with zipfile.ZipFile(zip_path, "r") as z:
        all_names = z.namelist()
        # Find root folder prefix inside zip
        chunk_files = sorted([n for n in all_names if re.search(r"/c\d+\.js$", n)])
        if not chunk_files:
            raise RuntimeError(f"压缩包中未找到 Moect 分片文件 c*.js: {zip_path}")
        root_prefix = chunk_files[0].rsplit("/", 1)[0] + "/"

        raw_msgs = []
        for cf in chunk_files:
            s = z.read(cf).decode("utf-8")
            prefix = "window.__wxChunk="
            if s.startswith(prefix):
                s = s[len(prefix):].strip().rstrip(";")
            raw_msgs.extend(json.loads(s))

        # Extract avatars
        he_avatar_rel = None
        she_avatar_rel = None
        for m in raw_msgs:
            av = m.get("avatar")
            if av and m.get("is_sender") and not he_avatar_rel:
                he_avatar_rel = root_prefix + av
            elif av and not m.get("is_sender") and m.get("sender") != "系统" and not she_avatar_rel:
                she_avatar_rel = root_prefix + av
            if he_avatar_rel and she_avatar_rel:
                break
        if he_avatar_rel and he_avatar_rel in all_names:
            avatars["he"] = convert_avatar_to_dataurl(z.read(he_avatar_rel))
        if she_avatar_rel and she_avatar_rel in all_names:
            avatars["she"] = convert_avatar_to_dataurl(z.read(she_avatar_rel))

        # Parse messages
        for idx, m in enumerate(raw_msgs, 1):
            sid = str(m.get("server_id") or m.get("local_id") or idx)
            ct = int(m.get("create_time", 0))
            time_str = m.get("time_str") or datetime.datetime.fromtimestamp(ct).strftime("%Y-%m-%d %H:%M:%S")
            date_str = time_str[:10]
            if m.get("sender") == "系统" or m.get("kind") == "system":
                sender = "sys"
            else:
                sender = "he" if m.get("is_sender") else "she"
            kind = m.get("kind", "text")
            text = m.get("text", "")
            quote = ""
            extra = m.get("extra") or {}
            if kind == "quote":
                quote = str(extra.get("quote_text") or extra.get("refer_text") or extra.get("refer_content") or "")

            item = {
                "id": f"wx_{sid}_{idx}",
                "source": "wechat",
                "ts": ct,
                "timeStr": time_str,
                "date": date_str,
                "sender": sender,
                "kind": kind,
                "text": text,
            }
            if quote:
                item["quote"] = quote

            # Enrich VoIP call records from Moect SQLite snapshot
            if kind == "voip" or m.get("type") == 50:
                item["kind"] = "voip"
                v = voip_map.get(sid)
                if v:
                    item["text"] = v["bubbleText"] or "[语音通话]"
                    item["call"] = v
                else:
                    item["call"] = {
                        "bubbleText": text or "[语音通话]",
                        "durationSec": parse_call_duration(text),
                        "roomType": "voice",
                        "msgType": "100",
                        "roomId": sid,
                        "endTs": ct,
                        "startTs": ct,
                    }

            # Encrypt images & voices into public/vault/media/*.enc
            resources = m.get("resources") or []
            if kind == "image" and resources:
                for res in resources:
                    rpath = root_prefix + res.get("path", "")
                    if rpath in all_names and not rpath.lower().endswith(".wxgf"):
                        try:
                            webp = convert_image_to_webp(z.read(rpath), max_side=1080, quality=76)
                            mid = hashlib.sha1(rpath.encode()).hexdigest()[:16]
                            enc = encrypt_blob(dek, webp)
                            with open(os.path.join(MEDIA_DIR, f"{mid}.enc"), "wb") as f:
                                f.write(enc)
                            item["mediaId"] = mid
                            item["mediaMime"] = "image/webp"
                            media_count["image"] += 1
                            media_bytes_total += len(enc)
                            break
                        except Exception:
                            pass
            elif kind == "voice" and resources:
                for res in resources:
                    rpath = root_prefix + res.get("path", "")
                    if rpath in all_names and rpath.lower().endswith(".wav"):
                        try:
                            raw_wav = z.read(rpath)
                            dur = get_wav_duration_sec(raw_wav)
                            mp3 = convert_wav_to_mp3(ffmpeg_bin, raw_wav)
                            mime = "audio/mpeg" if mp3 != raw_wav else "audio/wav"
                            mid = hashlib.sha1(rpath.encode()).hexdigest()[:16]
                            enc = encrypt_blob(dek, mp3)
                            with open(os.path.join(MEDIA_DIR, f"{mid}.enc"), "wb") as f:
                                f.write(enc)
                            item["mediaId"] = mid
                            item["mediaMime"] = mime
                            item["voiceSec"] = dur
                            item["text"] = f"[语音 {int(round(dur))}\"]" if dur > 0 else "[语音]"
                            media_count["voice"] += 1
                            media_bytes_total += len(enc)
                            break
                        except Exception:
                            pass

            messages.append(item)

    print(
        f"[WeChat] 解析 {len(messages)} 条消息 | 加密媒体: 图片 {media_count['image']} 张, "
        f"语音 {media_count['voice']} 条 (合计 {media_bytes_total/1024/1024:.2f} MB)"
    )
    return messages, avatars


def load_zuiyou(cfg: dict):
    zy_path = cfg.get("sources", {}).get("zuiyouJson", "")
    if not zy_path or not os.path.isfile(zy_path):
        print("[Zuiyou] 未找到最右历史 JSON，跳过。")
        return []
    with open(zy_path, "r", encoding="utf-8") as f:
        arr = json.load(f)
    out = []
    for it in arr:
        dt = datetime.datetime.strptime(it["time_str"], "%Y-%m-%d %H:%M:%S")
        sender = "sys" if it.get("sender") == "系统" else ("he" if it.get("is_sender") else "she")
        obj = {
            "id": it["id"],
            "source": "zuiyou",
            "ts": int(dt.timestamp()),
            "timeStr": it["time_str"],
            "date": it["time_str"][:10],
            "sender": sender,
            "kind": it.get("kind", "text"),
            "text": it.get("text", ""),
        }
        if it.get("quote"):
            obj["quote"] = it["quote"]
        out.append(obj)
    print(f"[Zuiyou] 加载 {len(out)} 条最右历史记录")
    return out


def compute_sentiment(all_msgs: list, rules: dict):
    def run_category(cat_key: str):
        rc = rules[cat_key]
        inc_res = [re.compile(p) for p in rc.get("includePatterns", [])]
        exc_res = [re.compile(p) for p in rc.get("excludePatterns", [])]
        exc_exact = rc.get("excludeExactContains", [])
        force_inc = set(rc.get("forceIncludeIds", []))
        force_exc = set(rc.get("forceExcludeIds", []))

        items = []
        total_mentions = 0
        by_he = 0
        by_she = 0

        for m in all_msgs:
            if m["kind"] not in ("text", "quote"):
                continue
            if m["sender"] not in ("he", "she"):
                continue
            txt = m["text"] or ""
            mid = m["id"]
            if mid in force_exc:
                continue

            if mid in force_inc:
                hit_count = 1
            else:
                if any(ex in txt for ex in exc_exact):
                    continue
                # Strip excluded phrases before running positive matching so mixed sentences
                # like "爱听 多说 我也爱你" still match "我也爱你" accurately.
                cleaned = txt
                for er in exc_res:
                    cleaned = er.sub(" ", cleaned)
                hits = []
                for ir in inc_res:
                    for match in ir.finditer(cleaned):
                        hits.append(match.span())
                if not hits:
                    continue
                # Merge overlapping spans
                hits.sort()
                merged = []
                for s, e in hits:
                    if not merged or s >= merged[-1][1]:
                        merged.append([s, e])
                    else:
                        merged[-1][1] = max(merged[-1][1], e)
                hit_count = len(merged)

            total_mentions += hit_count
            if m["sender"] == "he":
                by_he += hit_count
            else:
                by_she += hit_count
            items.append({
                "id": mid,
                "timeStr": m["timeStr"],
                "date": m["date"],
                "sender": m["sender"],
                "source": m["source"],
                "text": txt,
                "count": hit_count,
            })

        return {
            "total": total_mentions,
            "msgCount": len(items),
            "byHe": by_he,
            "byShe": by_she,
            "items": items,
        }

    love = run_category("love")
    miss = run_category("miss")
    like = run_category("like")

    # Baobao count
    bb_re = re.compile(rules.get("baobao", {}).get("pattern", "宝宝"))
    bb_he = bb_she = 0
    for m in all_msgs:
        if m["kind"] in ("text", "quote") and m["sender"] in ("he", "she"):
            c = len(bb_re.findall(m["text"] or ""))
            if m["sender"] == "he":
                bb_he += c
            else:
                bb_she += c

    # Curate sweet quotes pool dynamically from actual messages
    sweet_keywords = ("爱你", "想你", "喜欢你", "树懒", "小美", "杨桐", "小星星", "小火人", "上瘾", "永远", "未来", "幸福", "天籁", "乖乖")
    sweet_quotes = []
    seen_txt = set()
    for m in all_msgs:
        if m["kind"] not in ("text", "quote") or m["sender"] not in ("he", "she"):
            continue
        t = (m["text"] or "").strip()
        if 4 <= len(t) <= 68 and any(k in t for k in sweet_keywords) and t not in seen_txt:
            if not any(bad in t for bad in ("不想", "不爱", "火鸡面", "泡面", "睡觉了")):
                seen_txt.add(t)
                sweet_quotes.append({
                    "sender": m["sender"],
                    "timeStr": m["timeStr"],
                    "text": t,
                })

    return {
        "love": love,
        "miss": miss,
        "like": like,
        "baobao": {"total": bb_he + bb_she, "byHe": bb_he, "byShe": bb_she},
        "sweetQuotes": sweet_quotes[:60],
    }


def compute_stats(all_msgs: list, rules: dict):
    wx_cnt = sum(1 for m in all_msgs if m["source"] == "wechat")
    zy_cnt = sum(1 for m in all_msgs if m["source"] == "zuiyou")

    msg_by_sender = Counter()
    chars_by_sender = Counter()
    kind_counts = Counter()
    hourly_msgs = [0] * 24

    for m in all_msgs:
        kind_counts[m["kind"]] += 1
        if m["sender"] in ("he", "she"):
            msg_by_sender[m["sender"]] += 1
            if m["kind"] in ("text", "quote"):
                chars_by_sender[m["sender"]] += len(m["text"] or "")
        try:
            hr = int(m["timeStr"][11:13])
            hourly_msgs[hr] += 1
        except Exception:
            pass

    # Call statistics (deduplicating msgType == '101' multi-device hints)
    connected_calls = []
    attempt_count = 0
    calls_by_start_day = Counter()
    nat_day_seconds = defaultdict(int)
    hourly_call_minutes = [0.0] * 24

    for m in all_msgs:
        if m["kind"] != "voip":
            continue
        c = m.get("call") or {}
        if str(c.get("msgType", "100")) == "101":
            continue
        attempt_count += 1
        dur = int(c.get("durationSec", 0))
        if dur <= 0:
            continue
        start_ts = int(c.get("startTs", m["ts"] - dur))
        end_ts = int(c.get("endTs", m["ts"]))
        s_dt = datetime.datetime.fromtimestamp(start_ts)
        e_dt = datetime.datetime.fromtimestamp(end_ts)
        start_str = s_dt.strftime("%Y-%m-%d %H:%M:%S")
        end_str = e_dt.strftime("%Y-%m-%d %H:%M:%S")
        is_overnight = start_str[:10] != end_str[:10]

        connected_calls.append({
            "id": m["id"],
            "caller": m["sender"],
            "startTs": start_ts,
            "endTs": end_ts,
            "startStr": start_str,
            "endStr": end_str,
            "durationSec": dur,
            "bubbleText": c.get("bubbleText", m["text"]),
            "roomType": c.get("roomType", "voice"),
            "isOvernight": is_overnight,
        })
        calls_by_start_day[start_str[:10]] += 1

        # Split duration accurately across natural days (00:00 boundary) & hours
        cur_dt = s_dt
        while cur_dt < e_dt:
            next_mid = (cur_dt + datetime.timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
            seg_end = min(e_dt, next_mid)
            nat_day_seconds[cur_dt.strftime("%Y-%m-%d")] += int((seg_end - cur_dt).total_seconds())
            cur_dt = seg_end

        cur_h = s_dt
        while cur_h < e_dt:
            next_h = (cur_h + datetime.timedelta(hours=1)).replace(minute=0, second=0, microsecond=0)
            seg_end = min(e_dt, next_h)
            hourly_call_minutes[cur_h.hour] += (seg_end - cur_h).total_seconds() / 60.0
            cur_h = seg_end

    total_call_sec = sum(c["durationSec"] for c in connected_calls)
    avg_call_sec = int(total_call_sec / len(connected_calls)) if connected_calls else 0
    longest_call = max(connected_calls, key=lambda x: x["durationSec"]) if connected_calls else None
    overnight_count = sum(1 for c in connected_calls if c["isOvernight"])

    # Most calls day (supports ties)
    if calls_by_start_day:
        max_cnt = max(calls_by_start_day.values())
        top_cnt_days = sorted([d for d, v in calls_by_start_day.items() if v == max_cnt])
        most_calls_day = {"dates": top_cnt_days, "count": max_cnt}
    else:
        most_calls_day = {"dates": [], "count": 0}

    # Longest single natural day
    if nat_day_seconds:
        best_day, best_sec = max(nat_day_seconds.items(), key=lambda kv: kv[1])
        longest_day = {"date": best_day, "durationSec": best_sec}
    else:
        longest_day = {"date": "", "durationSec": 0}

    # Caller breakdown
    caller_stats = {
        "he": {"count": 0, "durationSec": 0},
        "she": {"count": 0, "durationSec": 0},
    }
    for c in connected_calls:
        if c["caller"] in caller_stats:
            caller_stats[c["caller"]]["count"] += 1
            caller_stats[c["caller"]]["durationSec"] += c["durationSec"]

    # Daily series across all calendar days from first call/msg to last
    all_dates = sorted(set(list(nat_day_seconds.keys()) + list(calls_by_start_day.keys())))
    daily_series = [
        {
            "date": d,
            "durationSec": nat_day_seconds.get(d, 0),
            "callCount": calls_by_start_day.get(d, 0),
        }
        for d in all_dates
    ]

    sentiment = compute_sentiment(all_msgs, rules)

    return {
        "generatedAt": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "overview": {
            "totalMessages": len(all_msgs),
            "wechatMessages": wx_cnt,
            "zuiyouMessages": zy_cnt,
            "byHe": msg_by_sender["he"],
            "byShe": msg_by_sender["she"],
            "charsByHe": chars_by_sender["he"],
            "charsByShe": chars_by_sender["she"],
            "totalChars": chars_by_sender["he"] + chars_by_sender["she"],
            "images": kind_counts["image"],
            "voices": kind_counts["voice"],
            "emojis": kind_counts["emoji"],
            "firstTime": all_msgs[0]["timeStr"] if all_msgs else "",
            "lastTime": all_msgs[-1]["timeStr"] if all_msgs else "",
        },
        "calls": {
            "totalSeconds": total_call_sec,
            "connectedCount": len(connected_calls),
            "attemptCount": attempt_count,
            "avgSeconds": avg_call_sec,
            "overnightCount": overnight_count,
            "longestCall": longest_call,
            "mostCallsDay": most_calls_day,
            "longestDay": longest_day,
            "byCaller": caller_stats,
            "dailySeries": daily_series,
            "records": connected_calls,
        },
        "hourly": {
            "messages": hourly_msgs,
            "callMinutes": [round(x, 1) for x in hourly_call_minutes],
        },
        "sentiment": sentiment,
    }


def derive_kek(pin: str, salt: bytes) -> bytes:
    kdf = PBKDF2HMAC(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        iterations=PBKDF2_ITERS,
    )
    return kdf.derive(pin.encode("utf-8"))


def sha256_hex(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


def build_vault(cfg: dict, stats: dict, all_msgs: list, avatars: dict, dek: bytes):
    # Remove pins plaintext from profile payload!
    safe_profile = {
        "siteTitle": cfg["siteTitle"],
        "siteSubtitle": cfg["siteSubtitle"],
        "dates": cfg["dates"],
        "bgm": cfg["bgm"],
        "couple": cfg["couple"],
        "avatars": avatars,
    }

    payload_obj = {
        "profile": safe_profile,
        "stats": stats,
        "initialTimeline": cfg.get("initialTimeline", []),
        "initialLetters": cfg.get("initialLetters", []),
        "messages": all_msgs,
    }

    raw_json = json.dumps(payload_obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    compressed = gzip.compress(raw_json, compresslevel=9)
    payload_iv = os.urandom(12)
    payload_ct = AESGCM(dek).encrypt(payload_iv, compressed, None)

    api_salt = cfg.get("apiAuthSalt", "change-me-starlight-salt-v1")
    slots = []
    double_hashes = []
    for role in ("he", "she"):
        pin_info = cfg["pins"][role]
        pin_code = str(pin_info["code"])
        salt = os.urandom(16)
        kek = derive_kek(pin_code, salt)
        slot_iv = os.urandom(12)
        api_token = sha256_hex(f"{pin_code}:{api_salt}")
        double_hashes.append(sha256_hex(api_token))
        slot_secret = json.dumps(
            {
                "dek": b64e(dek),
                "role": role,
                "apiToken": api_token,
                "welcome": pin_info["welcome"],
                "welcomeMeow": pin_info.get("welcomeMeow", pin_info["welcome"]),
            },
            ensure_ascii=False,
        ).encode("utf-8")
        wrapped = AESGCM(kek).encrypt(slot_iv, slot_secret, None)
        slots.append({
            "salt": b64e(salt),
            "iv": b64e(slot_iv),
            "wrapped": b64e(wrapped),
        })

    vault_doc = {
        "version": 1,
        "updatedAt": stats["generatedAt"],
        "lockQuestion": cfg.get("lockQuestion", "男主 / 女主的生日？（4 位）"),
        "kdf": "PBKDF2-SHA256",
        "iterations": PBKDF2_ITERS,
        "compression": "gzip",
        "slots": slots,
        "iv": b64e(payload_iv),
        "payload": b64e(payload_ct),
    }

    os.makedirs(VAULT_DIR, exist_ok=True)
    vault_path = os.path.join(VAULT_DIR, "vault.enc.json")
    with open(vault_path, "w", encoding="utf-8") as f:
        json.dump(vault_doc, f, ensure_ascii=False, separators=(",", ":"))

    print(
        f"[Vault] 加密完成: {vault_path} | 明文 {len(raw_json)/1024:.1f} KB -> "
        f"gzip {len(compressed)/1024:.1f} KB -> 密文文件 {os.path.getsize(vault_path)/1024:.1f} KB"
    )
    print(f"[Auth] 服务端双哈希校验值(供 edge-functions 使用): {double_hashes}")
    return double_hashes


def main():
    parser = argparse.ArgumentParser(description="同步聊天记录并生成加密数据仓")
    parser.add_argument("zip_path", nargs="?", default="", help="最新 Moect 导出 .zip 路径（留空自动查找桌面最新）")
    parser.add_argument("--config", default=DEFAULT_CONFIG_PATH, help="profile_config.json 路径")
    parser.add_argument("--export-recent-txt", default="", help="将最近新增聊天记录导出为纯文本，供自动星轨总结使用")
    parser.add_argument("--since-date", default="", help="与 --export-recent-txt 配合，仅导出该日期(YYYY-MM-DD)及之后的记录")
    parser.add_argument("--push", action="store_true", help="同步完成后自动 git commit & push origin main")
    args = parser.parse_args()

    if not os.path.isfile(args.config):
        raise FileNotFoundError(f"找不到配置文件: {args.config}")

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)
    with open(RULES_PATH, "r", encoding="utf-8") as f:
        rules = json.load(f)

    zip_path = args.zip_path.strip() or find_latest_zip(cfg)
    print(f"[Input] 使用聊天记录包: {zip_path}")

    she_wxid = cfg["couple"]["she"]["wxid"]
    db_info = find_latest_moect_db(cfg, she_wxid)
    voip_map = load_voip_from_moect(db_info)

    dek = os.urandom(32)
    ffmpeg_bin = find_ffmpeg()

    wx_msgs, avatars = load_wechat_from_zip(zip_path, cfg, voip_map, dek, ffmpeg_bin)
    zy_msgs = load_zuiyou(cfg)

    all_msgs = sorted(zy_msgs + wx_msgs, key=lambda x: (x["ts"], x["id"]))
    stats = compute_stats(all_msgs, rules)

    # Print clear audit summary
    c = stats["calls"]
    s = stats["sentiment"]
    print("\n================ 数据同步审计汇总 ================")
    print(f"总消息数: {stats['overview']['totalMessages']} (最右 {stats['overview']['zuiyouMessages']} + 微信 {stats['overview']['wechatMessages']})")
    print(f"时间跨度: {stats['overview']['firstTime']} ~ {stats['overview']['lastTime']}")
    print(f"总通话时长: {c['totalSeconds']}s = {c['totalSeconds']//3600}h{(c['totalSeconds']%3600)//60:02d}m{c['totalSeconds']%60:02d}s ({c['connectedCount']} 通接通 / {c['overnightCount']} 次通宵)")
    if c["longestCall"]:
        lc = c["longestCall"]
        print(f"最长单次通话: {lc['durationSec']//3600}h{(lc['durationSec']%3600)//60:02d}m{lc['durationSec']%60:02d}s ({lc['startStr']} ~ {lc['endStr']})")
    print(f"通话次数最多日: {c['mostCallsDay']['dates']} ({c['mostCallsDay']['count']} 次)")
    print(f"单日累计最久日: {c['longestDay']['date']} ({c['longestDay']['durationSec']//3600}h{(c['longestDay']['durationSec']%3600)//60:02d}m)")
    he_lbl = cfg.get("couple", {}).get("he", {}).get("storyName", "男主")
    she_lbl = cfg.get("couple", {}).get("she", {}).get("storyName", "女主")
    print(f"精准情感统计: 爱你={s['love']['total']}次({he_lbl}{s['love']['byHe']}/{she_lbl}{s['love']['byShe']}) | 想你={s['miss']['total']}次/{s['miss']['msgCount']}条({he_lbl}{s['miss']['byHe']}/{she_lbl}{s['miss']['byShe']}) | 喜欢你={s['like']['total']}次 | 宝宝={s['baobao']['total']}次")
    print(f"随机甜话池: {len(s['sweetQuotes'])} 句")
    print("==================================================\n")

    build_vault(cfg, stats, all_msgs, avatars, dek)

    if args.export_recent_txt:
        out_txt = args.export_recent_txt.strip()
        os.makedirs(os.path.dirname(os.path.abspath(out_txt)), exist_ok=True)
        since_d = args.since_date.strip()
        recent = [m for m in all_msgs if not since_d or (m.get("date") or "") >= since_d]
        with open(out_txt, "w", encoding="utf-8") as f:
            for m in recent:
                who = "何树" if m["sender"] == "he" else ("杨桐" if m["sender"] == "she" else "系统")
                txt = m.get("text") or ""
                if m.get("call") and m["call"].get("durationSec"):
                    sec = m["call"]["durationSec"]
                    txt = f"[语音通话 {sec//3600:02d}:{(sec%3600)//60:02d}:{sec%60:02d}]"
                f.write(f"{m['timeStr']} | {who} | {txt}\n")
        print(f"[Export] 已导出 {len(recent)} 条记录到 {out_txt}")

    # Auto-update public/images/bg-manifest.json if user placed custom background images
    img_dir = os.path.join(REPO_DIR, "public", "images")
    os.makedirs(img_dir, exist_ok=True)
    bg_manifest = {"mobile": "", "desktop": ""}
    for key in ("mobile", "desktop"):
        for ext in ("webp", "jpg", "jpeg", "png"):
            cand = os.path.join(img_dir, f"bg-{key}.{ext}")
            if os.path.isfile(cand):
                bg_manifest[key] = f"/images/bg-{key}.{ext}"
                break
    with open(os.path.join(img_dir, "bg-manifest.json"), "w", encoding="utf-8") as f:
        json.dump(bg_manifest, f, ensure_ascii=False, indent=2)

    if args.push:
        print("[Git] 正在提交并推送至 origin/main ...")
        subprocess.run(["git", "-C", REPO_DIR, "add", "public/vault", "public/images", "public/audio"], check=True)
        msg = f"data: sync chat vault ({stats['overview']['totalMessages']} msgs, {c['totalSeconds']//3600}h calls)"
        res = subprocess.run(["git", "-C", REPO_DIR, "commit", "-m", msg], capture_output=True, text=True)
        if res.returncode == 0:
            import socket
            import urllib.request
            proxies = urllib.request.getproxies()
            proxy_url = proxies.get("https") or proxies.get("http") or ""
            if not proxy_url:
                try:
                    with socket.create_connection(("127.0.0.1", 7890), timeout=0.6):
                        proxy_url = "http://127.0.0.1:7890"
                except OSError:
                    proxy_url = ""
            push_cmd = ["git", "-C", REPO_DIR]
            if proxy_url:
                push_cmd += ["-c", f"http.proxy={proxy_url}", "-c", f"https.proxy={proxy_url}"]
            push_cmd += ["-c", "http.version=HTTP/1.1", "push", "origin", "main"]
            subprocess.run(push_cmd, check=True)
            print("[Git] 推送完成！EdgeOne Makers 将在 ~1 分钟内自动构建更新。")
        else:
            print("[Git] 无新增变更或提交提示:", res.stdout, res.stderr)


if __name__ == "__main__":
    main()
