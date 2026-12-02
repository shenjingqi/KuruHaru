const normalizeTag = (value) =>
  String(value || "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[（）]/g, (character) => (character === "（" ? "(" : ")"))
    .replace(/\s+/g, "");

const getTagNames = (work) =>
  (Array.isArray(work?.tags) ? work.tags : [])
    .flatMap((tag) => {
      if (typeof tag === "string") return [tag];
      return [
        tag?.name,
        tag?.tag?.name,
        tag?.attributes?.name,
        tag?.i18n?.["zh-cn"]?.name,
        tag?.i18n?.["ja-jp"]?.name,
        tag?.i18n?.["en-us"]?.name,
        tag?.tag?.i18n?.["zh-cn"]?.name,
        tag?.tag?.i18n?.["ja-jp"]?.name,
        tag?.tag?.i18n?.["en-us"]?.name,
      ];
    })
    .map(normalizeTag)
    .filter(Boolean);

const normalizeTagRules = (rules) => {
  const normalized = new Set();
  const add = (value) => {
    const tag = normalizeTag(value);
    if (!tag) return;
    normalized.add(tag);
    String(value)
      .split(/[／/]/)
      .map(normalizeTag)
      .filter(Boolean)
      .forEach((alias) => normalized.add(alias));
  };

  (Array.isArray(rules) ? rules : []).forEach((rule) => {
    const rawRule = String(rule || "").trim();
    if (!rawRule) return;

    rawRule
      .split(/[\r\n,，;；$]+/)
      .map((value) => value.trim())
      .filter(
        (value) =>
          value &&
          !/^-?tagw?\s*[:：]/i.test(value) &&
          !/^-?lang\s*[:：]/i.test(value) &&
          !/^duration\s*[:：]/i.test(value) &&
          !/^rate\s*[:：]/i.test(value),
      )
      .forEach(add);

    for (const match of rawRule.matchAll(
      /\$?-?tagw?\s*[:：]\s*([^$\s,，;；]+)/gi,
    )) {
      add(match[1]);
    }
  });

  return [...normalized];
};

export const matchesTags = (work, config = {}) => {
  const tags = new Set(getTagNames(work));
  const include = normalizeTagRules(config.includeTags);
  const exclude = normalizeTagRules(config.excludeTags);
  if (exclude.some((tag) => tags.has(tag))) return false;
  if (!include.length) return true;
  return config.requireAllIncludeTags
    ? include.every((tag) => tags.has(tag))
    : include.some((tag) => tags.has(tag));
};

export const matchesExcludedTags = (work, config = {}) => {
  const tags = new Set(getTagNames(work));
  const exclude = normalizeTagRules(config.excludeTags);
  return exclude.some((tag) => tags.has(tag));
};
