import { segment, OutputFormat } from 'pinyin-pro'
import { fluencyLevel, isBeginnerLevel, pairKeyOf, readLanguagePair } from './languagePair'

const HAN = /\p{Script=Han}/u

const PUNCT = {
  '，': ',',
  '。': '.',
  '？': '?',
  '！': '!',
  '、': ',',
  '：': ':',
  '；': ';',
  '（': '(',
  '）': ')',
  '「': '"',
  '」': '"',
  '『': '"',
  '』': '"',
  '“': '"',
  '”': '"',
  '‘': "'",
  '’': "'",
  '…': '...',
  '—': '-',
  '～': '~',
}

const OPEN = new Set(['(', '"', "'"])
const CLOSE = new Set([',', '.', '!', '?', ';', ':', ')', '"', "'"])

export function isMandarin(language) {
  return String(language || '').toLowerCase() === 'zh-cn'
}

export function showsPinyin(saved, nativeLanguage, targetLanguage, level) {
  if (!isMandarin(targetLanguage)) {
    return false
  }
  const choice = saved?.pinyin?.[pairKeyOf({ nativeLanguage, targetLanguage })]
  if (typeof choice === 'boolean') {
    return choice
  }
  return isBeginnerLevel(level || fluencyLevel(saved, nativeLanguage, targetLanguage))
}

export function pairShowsPinyin(userId, nativeLanguage, targetLanguage) {
  const saved = readLanguagePair(userId)
  return showsPinyin(saved, nativeLanguage, targetLanguage, fluencyLevel(saved, nativeLanguage, targetLanguage))
}

export function pinyinOf(text, lang, enabled) {
  if (!enabled || !isMandarin(lang)) {
    return ''
  }
  return mandarinReading(text)
}

export function mandarinReading(text) {
  const value = String(text || '').trim()
  if (!value || !HAN.test(value)) {
    return ''
  }
  let parts = []
  try {
    parts = segment(value, {
      toneType: 'symbol',
      format: OutputFormat.AllSegment,
      toneSandhi: true,
      nonZh: 'consecutive',
      segmentit: 2,
    })
  } catch {
    return ''
  }
  if (!Array.isArray(parts)) {
    return ''
  }
  let reading = ''
  for (const part of parts) {
    const origin = String(part?.origin || '')
    if (!origin) {
      continue
    }
    if (HAN.test(origin)) {
      const syllable = String(part.result || '').toLowerCase()
      if (!syllable) {
        continue
      }
      if (reading && !reading.endsWith(' ') && !OPEN.has(reading.at(-1))) {
        reading += ' '
      }
      reading += syllable
      continue
    }
    const mapped = [...origin].map((char) => PUNCT[char] ?? char).join('')
    for (const char of mapped) {
      if (char === ' ') {
        if (reading && !reading.endsWith(' ')) {
          reading += ' '
        }
        continue
      }
      if (OPEN.has(char)) {
        if (reading && !reading.endsWith(' ') && !OPEN.has(reading.at(-1))) {
          reading += ' '
        }
        reading += char
        continue
      }
      if (CLOSE.has(char)) {
        reading = reading.trimEnd() + char
        continue
      }
      if (reading && !reading.endsWith(' ') && !OPEN.has(reading.at(-1))) {
        reading += ' '
      }
      reading += char
    }
  }
  reading = reading.replace(/\s+/g, ' ').trim()
  if (!reading) {
    return ''
  }
  return reading.charAt(0).toLocaleUpperCase('en') + reading.slice(1)
}
