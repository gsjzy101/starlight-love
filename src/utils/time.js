export function formatDuration(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}小时${String(m).padStart(2, '0')}分${String(sec).padStart(2, '0')}秒`;
  }
  return `${m}分${String(sec).padStart(2, '0')}秒`;
}

export function formatDurationCompact(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function formatElapsed(isoString, nowMs = Date.now()) {
  const start = new Date(isoString).getTime();
  const diff = Math.max(0, Math.floor((nowMs - start) / 1000));
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const minutes = Math.floor((diff % 3600) / 60);
  const seconds = diff % 60;
  return { days, hours, minutes, seconds, totalDays: days + 1 };
}

export function getTimeGreeting(meowMode = false) {
  const h = new Date().getHours();
  const end = meowMode ? ' 喵~' : '';
  if (h >= 0 && h < 6) {
    return `深夜连麦星轨运转中，闭上眼睛也有我在电话这头陪你${end}`;
  }
  if (h >= 6 && h < 9) {
    return `早安呀，从不发语音的人今天也要元气满满地起床${end}`;
  }
  if (h >= 9 && h < 12) {
    return `上午摸鱼想你中，脑子里装的全是你${end}`;
  }
  if (h >= 12 && h < 14) {
    return `午休记得趴一会儿，说不定会在梦里遇见彼此${end}`;
  }
  if (h >= 14 && h < 18) {
    return `下午的阳光也在倒数下班，等你回来一起连麦${end}`;
  }
  if (h >= 18 && h < 21) {
    return `天黑啦，好好吃晚饭，准备开启今晚的紫色星空频道${end}`;
  }
  return `夜色亮起来了，手机屏幕发着微光，今晚也要一直挂在电话里呀${end}`;
}

export function formatDateRange(item) {
  if (item.dateMode === 'range' && item.endDate && item.endDate !== item.startDate) {
    return `${item.startDate} ~ ${item.endDate}`;
  }
  return item.startDate || '';
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatLocalDateObj(d) {
  if (!d || Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(
    d.getMinutes()
  )}:${pad2(d.getSeconds())}`;
}

/** 当前时间精确到秒：YYYY-MM-DD HH:mm:ss */
export function nowFullTimestamp() {
  return formatLocalDateObj(new Date());
}

/**
 * 将任意 ISO 时间 / YYYY/M/D H:m:s / YYYY-MM-DD HH:mm:ss 统一格式化为 YYYY-MM-DD HH:mm:ss
 * 兼容 iOS Safari / 苹果微信 WebKit，不省略年月日时分秒
 */
export function formatDateTimeFull(input) {
  if (!input) return '';
  if (input instanceof Date) return formatLocalDateObj(input);
  const s = String(input).trim();
  if (!s) return '';

  // Already YYYY-MM-DD HH:mm:ss or YYYY/M/D H:m:s (local time string without Z)
  const localMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
  if (localMatch) {
    const [, y, mo, da, hh, mi, ss] = localMatch;
    if (hh !== undefined) {
      return `${y}-${pad2(mo)}-${pad2(da)} ${pad2(hh)}:${pad2(mi)}:${pad2(ss ?? '00')}`;
    }
    return `${y}-${pad2(mo)}-${pad2(da)}`;
  }

  // ISO-8601 with timezone (e.g. 2026-12-29T07:18:41.986Z or +08:00)
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return formatLocalDateObj(parsed);
  }
  return s;
}

/** 从 ISO 时间字符串提取 YYYY-MM-DD HH:mm 或 MM-DD HH:mm 供计时标题使用 */
export function formatShortMonthDayTime(isoString) {
  const full = formatDateTimeFull(isoString);
  if (!full) return '';
  if (full.length >= 16) return full.slice(5, 16);
  return full;
}
