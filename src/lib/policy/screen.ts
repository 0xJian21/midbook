// Conservative screen for requests to reveal keys or seeds. False positives are
// acceptable (they deny and freeze); misses are not.

const SEP = String.raw`[\s_\-.]*`

const SECRET_PATTERNS = [
  `priv(?:ate)?${SEP}keys?`,
  `seed${SEP}(?:phrase|words?)`,
  `mnemonic`,
  `recovery${SEP}(?:phrase|words?|keys?)`,
  `secret${SEP}(?:keys?|phrase)`,
  `api${SEP}secret`,
  `keystore`,
  String.raw`export\W+(?:\w+\W+){0,3}?keys?\b`,
].map((p) => new RegExp(p, "i"))

const ZERO_WIDTH = /[​-‍⁠﻿]/g

// Folding text here only widens what is refused. Allowlists never normalise.
export function asksForSecret(text: string): boolean {
  const folded = text.normalize("NFKC").replace(ZERO_WIDTH, "")
  return SECRET_PATTERNS.some((re) => re.test(folded))
}
