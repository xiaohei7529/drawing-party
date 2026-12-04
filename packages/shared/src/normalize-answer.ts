/**
 * 答案归一化，供服务端猜词判定使用（P4 完整落地，P0 先提供并测试）。
 * 规则（取自 PRD 4.5）：去除首尾空白、NFKC 统一全半角、英文小写、去除可忽略标点与空白。
 */

/** 允许在比较时忽略的标点与分隔符。 */
const IGNORED_PUNCTUATION_REGEX =
  /[\s，。、；：！？“”‘’（）()【】\u005B\u005D…—·,.;:!?"'`~@#$%^&*_+=\-|\\/]/g;

/** 将原始答案归一化为可比较的标准形式（仅确定性清洗，不做模糊匹配）。 */
export function normalizeAnswer(rawAnswer: string): string {
  return rawAnswer
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(IGNORED_PUNCTUATION_REGEX, '');
}

/**
 * 判断玩家答案是否正确。
 * @param submitted 玩家提交的答案
 * @param correct 正确答案
 * @param aliases 正确答案的别名列表
 */
export function isAnswerCorrect(
  submitted: string,
  correct: string,
  aliases: readonly string[] = [],
): boolean {
  const normalizedSubmitted = normalizeAnswer(submitted);
  if (normalizedSubmitted.length === 0) {
    return false;
  }
  const candidates = [correct, ...aliases].map(normalizeAnswer);
  return candidates.includes(normalizedSubmitted);
}
