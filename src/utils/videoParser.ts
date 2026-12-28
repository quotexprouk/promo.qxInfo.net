import type { VideoPlatform } from '../types';

export interface ParsedVideo {
  isValid: boolean;
  platform: VideoPlatform;
  originalUrl: string;
  embedUrl: string | null;
  domain: string;
  label: string;
  isVerticalHint: boolean;
}

const DIRECT_VIDEO_EXT = /\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i;

export function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s<>"']+/i);
  if (!match) return null;
  const candidate = match[0].replace(/[),.;!?]+$/, '');
  return isValidHttpUrl(candidate) ? candidate : null;
}

export function parseVideoUrl(raw: string): ParsedVideo {
  const trimmed = raw.trim();
  if (!isValidHttpUrl(trimmed)) {
    return {
      isValid: false,
      platform: 'none',
      originalUrl: '',
      embedUrl: null,
      domain: '',
      label: '',
      isVerticalHint: false,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      platform: 'none',
      originalUrl: '',
      embedUrl: null,
      domain: '',
      label: '',
      isVerticalHint: false,
    };
  }

  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  const path = parsed.pathname;

  // 1. Direct MP4 / WebM / MOV / Cloudinary video URLs
  if (
    DIRECT_VIDEO_EXT.test(path) ||
    (host.includes('cloudinary.com') && path.includes('/video/upload/'))
  ) {
    return {
      isValid: true,
      platform: 'mp4',
      originalUrl: trimmed,
      embedUrl: trimmed,
      domain: host,
      label: 'Direct Video',
      isVerticalHint: false,
    };
  }

  // 2. YouTube & YouTube Shorts
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    let videoId = '';
    let isShort = false;

    if (host === 'youtu.be') {
      videoId = path.split('/').filter(Boolean)[0] || '';
    } else if (path.startsWith('/shorts/')) {
      videoId = path.split('/')[2] || '';
      isShort = true;
    } else if (path.startsWith('/embed/')) {
      videoId = path.split('/')[2] || '';
    } else if (path.startsWith('/live/')) {
      videoId = path.split('/')[2] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }

    if (/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return {
        isValid: true,
        platform: 'youtube',
        originalUrl: trimmed,
        embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`,
        domain: host,
        label: isShort ? 'Short Clip' : 'Video Clip',
        isVerticalHint: isShort,
      };
    }
  }

  // 3. Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = path.match(/\/(?:video\/)?(\d{6,14})/);
    if (match?.[1]) {
      return {
        isValid: true,
        platform: 'vimeo',
        originalUrl: trimmed,
        embedUrl: `https://player.vimeo.com/video/${match[1]}`,
        domain: host,
        label: 'Video Clip',
        isVerticalHint: false,
      };
    }
  }

  // 4. Google Drive public video file
  if (host === 'drive.google.com') {
    const fileMatch = path.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const idParam = parsed.searchParams.get('id');
    const fileId = fileMatch?.[1] || idParam || '';
    if (fileId && /^[a-zA-Z0-9_-]{10,80}$/.test(fileId)) {
      return {
        isValid: true,
        platform: 'gdrive',
        originalUrl: trimmed,
        embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
        domain: host,
        label: 'Cloud Video',
        isVerticalHint: false,
      };
    }
  }

  // 5. TikTok video link
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    const match = path.match(/\/video\/(\d{10,24})/);
    if (match?.[1]) {
      return {
        isValid: true,
        platform: 'tiktok',
        originalUrl: trimmed,
        embedUrl: `https://www.tiktok.com/embed/v2/${match[1]}`,
        domain: host,
        label: 'Short Clip',
        isVerticalHint: true,
      };
    }
    return {
      isValid: true,
      platform: 'tiktok',
      originalUrl: trimmed,
      embedUrl: null,
      domain: host,
      label: 'Short Clip',
      isVerticalHint: true,
    };
  }

  // 6. Generic safe video/web link
  return {
    isValid: true,
    platform: 'link',
    originalUrl: trimmed,
    embedUrl: null,
    domain: host,
    label: 'Video Link',
    isVerticalHint: false,
  };
}

export function getPlatformLabel(platform: VideoPlatform): string {
  switch (platform) {
    case 'youtube':
      return 'Video Clip';
    case 'mp4':
      return 'Direct Video';
    case 'gdrive':
      return 'Cloud Video';
    case 'vimeo':
      return 'Video Clip';
    case 'tiktok':
      return 'Short Clip';
    case 'link':
      return 'Shared Link';
    default:
      return '';
  }
}
