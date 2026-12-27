// @ts-check

/**
 * Интерфейс репозитория прогресса (список пройденных нод).
 */
export class ProgressRepository {
  /**
   * Загружает список id пройденных нод для пользователя.
   * @param {string} userId
   * @returns {Promise<string[]>}
   */
  async loadMasteredIds(userId) {
    throw new Error("ProgressRepository.loadMasteredIds() must be implemented");
  }

  /**
   * Сохраняет список id пройденных нод (полная замена).
   * @param {string} userId
   * @param {string[]} ids
   * @returns {Promise<void>}
   */
  async saveMasteredIds(userId, ids) {
    throw new Error("ProgressRepository.saveMasteredIds() must be implemented");
  }
}