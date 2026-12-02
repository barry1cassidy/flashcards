import catalog from './starterWords.json'

export function starterDecks() {
  return catalog.decks
}

export function starterWords(deckId, nativeLanguage, targetLanguage) {
  if (!nativeLanguage || !targetLanguage) {
    return []
  }
  return catalog.words
    .filter((word) => word.decks.includes(deckId))
    .map((word) => ({
      id: word.id,
      front: word.text[targetLanguage] || '',
      back: word.text[nativeLanguage] || '',
    }))
    .filter((word) => word.front && word.back)
}
