export default function PinyinText({ text, reading }) {
  if (!reading) {
    return text
  }
  return (
    <>
      {text} <span className="pinyin">({reading})</span>
    </>
  )
}
