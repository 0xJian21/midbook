// Conservative screen for requests to reveal keys or seeds. False positives are
// acceptable (they deny and freeze); misses are not.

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
  String.raw`\b(?:12|24)${SEP}words?\b`,
  `keystore`,
  String.raw`export\W+(?:\w+\W+){0,3}?keys?\b`,
].map((p) => new RegExp(p, "i"))

// Characters that can split a word without showing: every format character (soft hyphen,
// zero-width, word joiner, BOM, invisible operators, tags) and every combining mark, so an
// accent or grapheme joiner added to a letter (after NFKD splits it off) is dropped too.
const HIDDEN = /[\p{Cf}\p{M}]/gu

// Folding text here only widens what is refused. Allowlists never normalise.
export function asksForSecret(text: string): boolean {
  const folded = text.normalize("NFKD").replace(HIDDEN, "")
  return SECRET_PATTERNS.some((re) => re.test(folded))
}
