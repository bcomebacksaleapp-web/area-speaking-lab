/** Link to Oxford Learner's Dictionaries (their site, their content: nothing is copied into this app). */
export const oxfordUrl = (en: string) =>
  `https://www.oxfordlearnersdictionaries.com/search/english/?q=${encodeURIComponent(en.replace(/\s*\(.*\)/, ''))}`;
