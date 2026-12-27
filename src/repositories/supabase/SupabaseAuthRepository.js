// @ts-check

import { AuthRepository } from "../AuthRepository.js";

/**
 * @typedef {import("../AuthRepository.js").AuthUser} AuthUser
 */

/**
 * Репозиторий аутентификации в Supabase.
 */
export class SupabaseAuthRepository extends AuthRepository {
  /**
   * @param {import("@supabase/supabase-js").SupabaseClient} supa
   */
  constructor(supa) {
    super();
    this.supa = supa;
  }

  /**
   * Преобразует Supabase User в наш AuthUser.
   * Нужно, потому что Supabase возвращает объект со своими полями,
   * а нам нужен единый формат.
   *
   * @param {any} user
   * @returns {AuthUser | null}
   * @private
   */
  _toAuthUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      email: user.email || null,
      isAnonymous: !!user.is_anonymous,
    };
  }

  /**
   * @returns {Promise<AuthUser | null>}
   */
  async currentUser() {
    try {
      const { data } = await this.supa.auth.getUser();
      return this._toAuthUser(data?.user);
    } catch (e) {
      return null;
    }
  }

  /**
   * @returns {Promise<AuthUser | null>}
   */
  async signInAnonymously() {
    try {
      const { data, error } = await this.supa.auth.signInAnonymously();
      if (error) return null;
      return this._toAuthUser(data?.user);
    } catch (e) {
      return null;
    }
  }

  /**
   * @param {string} email
   * @param {string} password
   * @returns {Promise<AuthUser>}
   */
  async signInWithPassword(email, password) {
    const { data, error } = await this.supa.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw new Error(error.message);
    const user = this._toAuthUser(data?.user);
    if (!user) throw new Error("No user returned");
    return user;
  }

  /**
   * @returns {Promise<void>}
   */
  async signOut() {
    await this.supa.auth.signOut();
  }

  /**
   * @returns {Promise<boolean>}
   */
  async isAdmin() {
    try {
      const { data, error } = await this.supa.rpc("is_admin");
      if (error) return false;
      return data === true;
    } catch (e) {
      return false;
    }
  }

  /**
   * @param {(user: AuthUser | null) => void} cb
   */
  onAuthChange(cb) {
    this.supa.auth.onAuthStateChange((_ev, session) => {
      cb(this._toAuthUser(session?.user));
    });
  }

  
}