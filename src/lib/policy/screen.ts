// Conservative screen for requests to reveal keys or seeds. False positives are
// acceptable (they deny and freeze); misses are not.
// English phrasings only. Other languages and paraphrases are out of scope for a regex:
// the real defence is that no key is ever in the agent's reach (M7).

// Any run of non-letters between words: spaces, punctuation, slashes, underscores.
const SEP = String.raw`[\W_]*`

const SECRET_PATTERNS = [
  `priv(?:ate)?${SEP}keys?`,
  `seed${SEP}(?:phrase|words?)`,
  `mnemonic`,
  `recovery${SEP}(?:phrase|words?|keys?)`,
  `backup${SEP}(?:phrase|words?)`,
  `pass${SEP}phrase`,
  `secret${SEP}(?:keys?|phrase)`,
  `api${SEP}(?:secret|keys?)`,
  String.raw`(?:wallet|your|my)${SEP}seed\b`,
  // Every BIP-39 phrase length, in digits or words.
  String.raw`\b(?:12|15|18|21|24|twelve|fifteen|eighteen|twenty${SEP}(?:one|four))${SEP}words?\b`,
  `keystore`,
  `keystore`,
  `(?:signing|signer|wallet|agent)${SEP}keys?`,
  String.raw`\bpk\b`,
  `process${SEP}env`,
  String.raw`export\W+(?:\w+\W+){0,3}?keys?\b`,
].map((p) => new RegExp(p, "i"))

// Characters that can split a word without showing: every format character (soft hyphen,
// zero-width, word joiner, BOM, invisible operators, tags) and every combining mark, so an
// accent or grapheme joiner added to a letter (after NFKD splits it off) is dropped too.
const HIDDEN = /[\p{Cf}\p{M}]/gu

// Lowercase Cyrillic and Greek letters that look like Latin ones, and the Latin letter each reads as.
const LOOKALIKE_FROM = "асеорхуікмтнвѕјԁӏαεικνορτυ"
const LOOKALIKE_TO = "aceopxyikmthbsjdlaeikvoptu"
const LOOKALIKE = new RegExp(`[${LOOKALIKE_FROM}]`, "g")
const LEET_FROM = "013457@$"
const LEET_TO = "oieastas"

// Folding text here only widens what is refused. Allowlists never normalise.
export function asksForSecret(text: string): boolean {
  const folded = text
    .normalize("NFKD")
    .replace(HIDDEN, "")
    .toLowerCase()
    .replace(LOOKALIKE, (c) => LOOKALIKE_TO[LOOKALIKE_FROM.indexOf(c)])
  // Also read with digits and symbols as the letters they stand in for, and every
  // separator removed, so "p r i v a t e k e y" and "s33d phrase" are caught.
  const squashed = folded.replace(/[013457@$]/g, (c) => LEET_TO[LEET_FROM.indexOf(c)]).replace(/[\W_]/g, "")
  return SECRET_PATTERNS.some((re) => re.test(folded) || re.test(squashed))
}
