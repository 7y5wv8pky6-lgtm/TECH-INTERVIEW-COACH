/**
 * Users and profiles (PRD §7: User, UserProfile).
 * The password hash never leaves this module except through findForLogin().
 */
import type { ExperienceLevel, Language } from "../../../../shared/domain";
import type { Sql } from "../db";
import { EmailAlreadyExistsError, isUniqueViolation, mapDbError } from "../errors";

export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserProfile {
  userId: string;
  targetRole: string;
  experienceLevel: ExperienceLevel;
  language: Language;
  topics: string[];
  updatedAt: Date;
}

export type ProfileInput = Pick<UserProfile, "targetRole" | "experienceLevel" | "language" | "topics">;

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export class UserRepository {
  constructor(private readonly sql: Sql) {}

  async create(input: { email: string; name: string; passwordHash: string }): Promise<User> {
    try {
      const [user] = await this.sql<User[]>`
        insert into app.users (email, name, password_hash)
        values (${normalizeEmail(input.email)}, ${input.name.trim()}, ${input.passwordHash})
        returning id, email, name, created_at, updated_at`;
      return user!;
    } catch (e) {
      if (isUniqueViolation(e, "users_email_lower_uq")) throw new EmailAlreadyExistsError();
      return mapDbError(e);
    }
  }

  async findById(id: string): Promise<User | null> {
    const [user] = await this.sql<User[]>`
      select id, email, name, created_at, updated_at from app.users where id = ${id}`;
    return user ?? null;
  }

  /** Only for the login flow: returns the hash so the caller can verify the password. */
  async findForLogin(email: string): Promise<(User & { passwordHash: string }) | null> {
    const [row] = await this.sql<(User & { passwordHash: string })[]>`
      select id, email, name, created_at, updated_at, password_hash
      from app.users where lower(email) = ${normalizeEmail(email)}`;
    return row ?? null;
  }

  /** FR-09: deletes the account and, via ON DELETE CASCADE, all of its data. */
  async delete(id: string): Promise<boolean> {
    const rows = await this.sql`delete from app.users where id = ${id} returning id`;
    return rows.length === 1;
  }

  async getProfile(userId: string): Promise<UserProfile | null> {
    const [profile] = await this.sql<UserProfile[]>`
      select user_id, target_role, experience_level, language, topics, updated_at
      from app.user_profiles where user_id = ${userId}`;
    return profile ?? null;
  }

  async upsertProfile(userId: string, input: ProfileInput): Promise<UserProfile> {
    const topics = [...new Set(input.topics.map((t) => t.trim()).filter(Boolean))];
    try {
      const [profile] = await this.sql<UserProfile[]>`
        insert into app.user_profiles (user_id, target_role, experience_level, language, topics)
        values (${userId}, ${input.targetRole.trim()}, ${input.experienceLevel}, ${input.language},
                ${this.sql.array(topics)}::text[])
        on conflict (user_id) do update set
          target_role      = excluded.target_role,
          experience_level = excluded.experience_level,
          language         = excluded.language,
          topics           = excluded.topics
        returning user_id, target_role, experience_level, language, topics, updated_at`;
      return profile!;
    } catch (e) {
      return mapDbError(e);
    }
  }
}
