export interface UserRecord {
  id: number;
  firstname: string;
  lastname: string;
  email: string;
  password_hash: string;
  role: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface ClassRecord {
  id: number;
  user_id: number;
  school_year_id: number | null;
  name: string;
  level: string;
  cycle: string | null;
  school_year: string;
  description: string;
  archived: boolean;
  is_primary: boolean;
  grading_system: string;
  created_at: Date;
  updated_at: Date;
}

interface UserWhereUnique {
  email?: string;
  id?: number;
}

interface UserCreateData {
  firstname: string;
  lastname: string;
  email: string;
  password_hash: string;
  role: string;
  is_active: boolean;
}

interface UserUpdateData {
  password_hash?: string;
  role?: string;
  is_active?: boolean;
}

class MemoryUserModel {
  private records: Map<number, UserRecord> = new Map();
  private nextId = 1;
  private emailIndex: Map<string, number> = new Map();

  async findUnique({ where }: { where: UserWhereUnique }): Promise<UserRecord | null> {
    if (where.email !== undefined) {
      const id = this.emailIndex.get(where.email.toLowerCase());
      if (id === undefined) return null;
      return this.records.get(id) ?? null;
    }
    if (where.id !== undefined) {
      return this.records.get(where.id) ?? null;
    }
    return null;
  }

  async findMany(_args?: { where?: unknown }): Promise<UserRecord[]> {
    return Array.from(this.records.values());
  }

  async create({ data }: { data: UserCreateData }): Promise<UserRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: UserRecord = {
      id,
      ...data,
      created_at: now,
      updated_at: now,
    };
    this.records.set(id, record);
    this.emailIndex.set(data.email.toLowerCase(), id);
    return record;
  }

  async update({ where, data }: { where: UserWhereUnique; data: UserUpdateData }): Promise<UserRecord> {
    let record: UserRecord | null = null;

    if (where.email !== undefined) {
      const id = this.emailIndex.get(where.email.toLowerCase());
      if (id === undefined) throw new Error('Record not found');
      record = this.records.get(id) ?? null;
    } else if (where.id !== undefined) {
      record = this.records.get(where.id) ?? null;
    }

    if (!record) throw new Error('Record not found');

    const updated: UserRecord = {
      ...record,
      ...data,
      updated_at: new Date(),
    };
    this.records.set(record.id, updated);
    return updated;
  }
}

interface ClassWhereUnique {
  id?: number;
}

interface ClassCreateData {
  user_id: number;
  school_year_id?: number | null;
  name: string;
  level: string;
  cycle?: string | null;
  school_year: string;
  description: string;
  archived: boolean;
  is_primary?: boolean;
  grading_system?: string;
}

interface ClassUpdateData {
  name?: string;
  level?: string;
  school_year?: string;
  school_year_id?: number | null;
  description?: string;
  archived?: boolean;
  is_primary?: boolean;
  grading_system?: string;
}

interface ClassWhereFilter {
  user_id?: number;
  archived?: boolean;
  school_year_id?: number;
}

interface ClassFindManyArgs {
  where?: ClassWhereFilter;
  orderBy?: { [key: string]: 'asc' | 'desc' };
}

class MemoryClassModel {
  private records: Map<number, ClassRecord> = new Map();
  private nextId = 1;

  async findMany({ where, orderBy }: ClassFindManyArgs): Promise<ClassRecord[]> {
    let results = Array.from(this.records.values());

    if (where?.user_id !== undefined) {
      results = results.filter((r) => r.user_id === where.user_id);
    }
    if (where?.archived !== undefined) {
      results = results.filter((r) => r.archived === where.archived);
    }
    if (where?.school_year_id !== undefined) {
      results = results.filter((r) => r.school_year_id === where.school_year_id);
    }

    if (orderBy) {
      const key = Object.keys(orderBy)[0];
      const dir = orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof ClassRecord] as string | number | null;
        const bv = b[key as keyof ClassRecord] as string | number | null;
        if (av != null && bv != null && av < bv) return dir === 'asc' ? -1 : 1;
        if (av != null && bv != null && av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return results;
  }

  async findUnique({ where }: { where: ClassWhereUnique }): Promise<ClassRecord | null> {
    if (where.id !== undefined) {
      return this.records.get(where.id) ?? null;
    }
    return null;
  }

  async create({ data }: { data: ClassCreateData }): Promise<ClassRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: ClassRecord = {
      id,
      school_year_id: data.school_year_id ?? null,
      is_primary: data.is_primary ?? false,
      grading_system: data.grading_system ?? 'notes_1_6',
      cycle: data.cycle ?? null,
      ...data,
      created_at: now,
      updated_at: now,
    };
    this.records.set(id, record);
    return record;
  }

  async updateMany({ where, data }: { where: { user_id?: number; is_primary?: boolean; id?: { not?: number } }; data: Partial<ClassRecord> }): Promise<{ count: number }> {
    let count = 0;
    for (const [id, record] of this.records) {
      if (where.user_id !== undefined && record.user_id !== where.user_id) continue;
      if (where.is_primary !== undefined && record.is_primary !== where.is_primary) continue;
      if (where.id?.not !== undefined && record.id === where.id.not) continue;
      const updated: ClassRecord = { ...record, ...data, updated_at: new Date() };
      this.records.set(id, updated);
      count++;
    }
    return { count };
  }

  async update({ where, data }: { where: ClassWhereUnique; data: ClassUpdateData }): Promise<ClassRecord> {
    const record = where.id !== undefined ? this.records.get(where.id) : null;
    if (!record) throw new Error('Record not found');

    const updated: ClassRecord = {
      ...record,
      ...data,
      updated_at: new Date(),
    };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: ClassWhereUnique }): Promise<ClassRecord> {
    const record = where.id !== undefined ? this.records.get(where.id) : null;
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

export interface StudentRecord {
  id: number;
  class_id: number;
  lastname: string;
  firstname: string;
  birthdate: string;
  notes: string;
  gender: string;
  avs_number: string;
  native_language: string;
  spoken_language: string;
  religion: string;
  nationality: string;
  residence_country: string;
  commune: string;
  npa: string;
  street: string;
  street_number: string;
  address_complement: string;
  email: string;
  photo_url: string;
  // Sport et santé (YP-29)
  allergies: string;
  medical_history: string;
  special_diet: string;
  shoe_size: string;
  swimming_level: string;
  ski_level: string;
  laterality: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryStudentModel {
  private records: Map<number, StudentRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { class_id?: number | { in?: number[] }; id?: { in?: number[] } };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<StudentRecord[]> {
    let results = Array.from(this.records.values());

    if (args?.where?.class_id !== undefined) {
      const filter = args.where.class_id;
      if (typeof filter === 'number') {
        results = results.filter((r) => r.class_id === filter);
      } else if (filter.in !== undefined) {
        const ids = new Set(filter.in);
        results = results.filter((r) => ids.has(r.class_id));
      }
    }
    if (args?.where?.id?.in !== undefined) {
      const ids = new Set(args.where.id.in);
      results = results.filter((r) => ids.has(r.id));
    }

    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof StudentRecord];
        const bv = b[key as keyof StudentRecord];
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<StudentRecord | null> {
    if (where.id !== undefined) {
      return this.records.get(where.id) ?? null;
    }
    return null;
  }

  async create({ data }: { data: Omit<StudentRecord, 'id' | 'created_at' | 'updated_at' | 'allergies' | 'medical_history' | 'special_diet' | 'shoe_size' | 'swimming_level' | 'ski_level' | 'laterality'> & Partial<Pick<StudentRecord, 'allergies' | 'medical_history' | 'special_diet' | 'shoe_size' | 'swimming_level' | 'ski_level' | 'laterality'>> }): Promise<StudentRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: StudentRecord = {
      ...data,
      allergies: data.allergies ?? '',
      medical_history: data.medical_history ?? '',
      special_diet: data.special_diet ?? '',
      shoe_size: data.shoe_size ?? '',
      swimming_level: data.swimming_level ?? '',
      ski_level: data.ski_level ?? '',
      laterality: data.laterality ?? '',
      id,
      created_at: now,
      updated_at: now,
    };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<StudentRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<StudentRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');

    const updated: StudentRecord = {
      ...record,
      ...data,
      updated_at: new Date(),
    };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<StudentRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }

  async deleteMany({ where }: { where: { class_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.class_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.class_id === where.class_id) {
          this.records.delete(id);
          count++;
        }
      }
    }
    return { count };
  }
}

export interface ClassPlanRecord {
  id: number;
  class_id: number;
  name: string;
  plan_type: string;
  items: unknown;
  created_at: Date;
  updated_at: Date;
}

class MemoryClassPlanModel {
  private records: Map<number, ClassPlanRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { class_id?: number | { in?: number[] } };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<ClassPlanRecord[]> {
    let results = Array.from(this.records.values());

    if (args?.where?.class_id !== undefined) {
      const filter = args.where.class_id;
      if (typeof filter === 'number') {
        results = results.filter((r) => r.class_id === filter);
      } else if (filter.in !== undefined) {
        const ids = new Set(filter.in);
        results = results.filter((r) => ids.has(r.class_id));
      }
    }

    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof ClassPlanRecord] as string | number;
        const bv = b[key as keyof ClassPlanRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<ClassPlanRecord | null> {
    if (where.id !== undefined) {
      return this.records.get(where.id) ?? null;
    }
    return null;
  }

  async create({ data }: { data: Omit<ClassPlanRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<ClassPlanRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: ClassPlanRecord = {
      id,
      ...data,
      created_at: now,
      updated_at: now,
    };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<ClassPlanRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<ClassPlanRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');

    const updated: ClassPlanRecord = {
      ...record,
      ...data,
      updated_at: new Date(),
    };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<ClassPlanRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }

  async deleteMany({ where }: { where: { class_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.class_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.class_id === where.class_id) {
          this.records.delete(id);
          count++;
        }
      }
    }
    return { count };
  }
}

export interface ScheduleRecord {
  id: number;
  user_id: number;
  class_id: number | null;
  name: string;
  slots: unknown;
  created_at: Date;
  updated_at: Date;
}

class MemoryScheduleModel {
  private records: Map<number, ScheduleRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { user_id?: number; class_id?: number | { in?: number[] } };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<ScheduleRecord[]> {
    let results = Array.from(this.records.values());

    if (args?.where?.user_id !== undefined) {
      results = results.filter((r) => r.user_id === args.where!.user_id);
    }

    if (args?.where?.class_id !== undefined) {
      const filter = args.where.class_id;
      if (typeof filter === 'number') {
        results = results.filter((r) => r.class_id === filter);
      } else if (filter.in !== undefined) {
        const ids = new Set(filter.in);
        results = results.filter((r) => r.class_id !== null && ids.has(r.class_id));
      }
    }

    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof ScheduleRecord] as string | number;
        const bv = b[key as keyof ScheduleRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<ScheduleRecord | null> {
    if (where.id !== undefined) {
      return this.records.get(where.id) ?? null;
    }
    return null;
  }

  async create({ data }: { data: Omit<ScheduleRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<ScheduleRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: ScheduleRecord = {
      id,
      ...data,
      created_at: now,
      updated_at: now,
    };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<ScheduleRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<ScheduleRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');

    const updated: ScheduleRecord = {
      ...record,
      ...data,
      updated_at: new Date(),
    };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<ScheduleRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }

  async deleteMany({ where }: { where: { class_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.class_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.class_id === where.class_id) {
          this.records.delete(id);
          count++;
        }
      }
    }
    return { count };
  }
}

export interface ClassScheduleRecord {
  id: number;
  class_id: number;
  slots: unknown;
  created_at: Date;
  updated_at: Date;
}

class MemoryClassScheduleModel {
  private records: Map<number, ClassScheduleRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { class_id?: number | { in?: number[] } };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<ClassScheduleRecord[]> {
    let results = Array.from(this.records.values());

    if (args?.where?.class_id !== undefined) {
      const filter = args.where.class_id;
      if (typeof filter === 'number') {
        results = results.filter((r) => r.class_id === filter);
      } else if (filter.in !== undefined) {
        const ids = new Set(filter.in);
        results = results.filter((r) => ids.has(r.class_id));
      }
    }

    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof ClassScheduleRecord] as string | number;
        const bv = b[key as keyof ClassScheduleRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return results;
  }

  async findUnique({ where }: { where: { id?: number; class_id?: number } }): Promise<ClassScheduleRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    if (where.class_id !== undefined) {
      return Array.from(this.records.values()).find((r) => r.class_id === where.class_id) ?? null;
    }
    return null;
  }

  async create({ data }: { data: Omit<ClassScheduleRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<ClassScheduleRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: ClassScheduleRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<ClassScheduleRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<ClassScheduleRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: ClassScheduleRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async upsert({ where, create, update }: {
    where: { class_id: number };
    create: Omit<ClassScheduleRecord, 'id' | 'created_at' | 'updated_at'>;
    update: Partial<Omit<ClassScheduleRecord, 'id' | 'created_at' | 'updated_at'>>;
  }): Promise<ClassScheduleRecord> {
    const existing = Array.from(this.records.values()).find((r) => r.class_id === where.class_id);
    if (existing) {
      const updated: ClassScheduleRecord = { ...existing, ...update, updated_at: new Date() };
      this.records.set(existing.id, updated);
      return updated;
    }
    return this.create({ data: create });
  }

  async delete({ where }: { where: { id: number } }): Promise<ClassScheduleRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }

  async deleteMany({ where }: { where: { class_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.class_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.class_id === where.class_id) {
          this.records.delete(id);
          count++;
        }
      }
    }
    return { count };
  }
}

export interface JournalRecord {
  id: number;
  user_id: number;
  schedule_id: number | null;
  class_schedule_id: number | null;
  slot_id: string;
  lesson_date: string;
  status: string;
  content: unknown;
  class_id?: number | null;
  owner_user_id?: number | null;
  created_at: Date;
  updated_at: Date;
}

class MemoryJournalModel {
  private records: Map<number, JournalRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: {
      user_id?: number;
      schedule_id?: number | { in: number[] };
      class_schedule_id?: number | { in: number[] };
      slot_id?: string;
      lesson_date?: string;
      schedule_id_in?: number[];
      class_schedule_id_in?: number[];
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<JournalRecord[]> {
    let results = Array.from(this.records.values());

    if (args?.where?.user_id !== undefined) {
      results = results.filter((r) => r.user_id === args.where!.user_id);
    }
    if (args?.where?.schedule_id !== undefined) {
      const sid = args.where.schedule_id;
      if (typeof sid === 'number') {
        results = results.filter((r) => r.schedule_id === sid);
      } else if (sid && typeof sid === 'object' && 'in' in sid) {
        const ids = new Set(sid.in);
        results = results.filter((r) => r.schedule_id !== null && ids.has(r.schedule_id));
      }
    }
    if (args?.where?.class_schedule_id !== undefined) {
      const csid = args.where.class_schedule_id;
      if (typeof csid === 'number') {
        results = results.filter((r) => r.class_schedule_id === csid);
      } else if (csid && typeof csid === 'object' && 'in' in csid) {
        const ids = new Set(csid.in);
        results = results.filter((r) => r.class_schedule_id !== null && ids.has(r.class_schedule_id));
      }
    }
    if (args?.where?.slot_id !== undefined) {
      results = results.filter((r) => r.slot_id === args.where!.slot_id);
    }
    if (args?.where?.lesson_date !== undefined) {
      results = results.filter((r) => r.lesson_date === args.where!.lesson_date);
    }
    if (args?.where?.schedule_id_in !== undefined) {
      const ids = new Set(args.where.schedule_id_in);
      results = results.filter((r) => r.schedule_id !== null && ids.has(r.schedule_id));
    }
    if (args?.where?.class_schedule_id_in !== undefined) {
      const ids = new Set(args.where.class_schedule_id_in);
      results = results.filter((r) => r.class_schedule_id !== null && ids.has(r.class_schedule_id));
    }

    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof JournalRecord] as string | number;
        const bv = b[key as keyof JournalRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<JournalRecord | null> {
    if (where.id !== undefined) {
      return this.records.get(where.id) ?? null;
    }
    return null;
  }

  async findFirst(args?: Parameters<MemoryJournalModel['findMany']>[0]): Promise<JournalRecord | null> {
    const results = await this.findMany(args);
    return results[0] ?? null;
  }

  async create({ data }: { data: Omit<JournalRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<JournalRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: JournalRecord = {
      id,
      ...data,
      created_at: now,
      updated_at: now,
    };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<JournalRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<JournalRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: JournalRecord = {
      ...record,
      ...data,
      updated_at: new Date(),
    };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<JournalRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }

  async deleteMany({ where }: { where: { schedule_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.schedule_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.schedule_id === where.schedule_id) {
          this.records.delete(id);
          count++;
        }
      }
    }
    return { count };
  }
}

export interface SchoolYearRecord {
  id: number;
  user_id: number;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  is_primary: boolean;
  created_at: Date;
  updated_at: Date;
}

class MemorySchoolYearModel {
  private records: Map<number, SchoolYearRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { user_id?: number };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<SchoolYearRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) {
      results = results.filter((r) => r.user_id === args.where!.user_id);
    }
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof SchoolYearRecord] as string | number;
        const bv = b[key as keyof SchoolYearRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<SchoolYearRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<SchoolYearRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<SchoolYearRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: SchoolYearRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<SchoolYearRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<SchoolYearRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: SchoolYearRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async updateMany({
    where,
    data,
  }: {
    where: { user_id?: number; is_active?: boolean; is_primary?: boolean; id?: { not?: number } };
    data: Partial<Omit<SchoolYearRecord, 'id' | 'created_at' | 'updated_at'>>;
  }): Promise<{ count: number }> {
    let count = 0;
    for (const [id, record] of this.records) {
    if (where.user_id !== undefined && record.user_id !== where.user_id) continue;
      if (where.is_active !== undefined && record.is_active !== where.is_active) continue;
      if (where.is_primary !== undefined && record.is_primary !== where.is_primary) continue;
      if (where.id?.not !== undefined && record.id === where.id.not) continue;
      const updated: SchoolYearRecord = { ...record, ...data, updated_at: new Date() };
      this.records.set(id, updated);
      count++;
    }
    return { count };
  }

  async delete({ where }: { where: { id: number } }): Promise<SchoolYearRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

export interface ObservationRecord {
  id: number;
  user_id: number;
  school_year_id: number | null;
  class_id: number | null;
  student_id: number;
  discipline: string;
  custom_discipline: string;
  observation_date: string;
  start_time: string;
  end_time: string;
  per_objectives: unknown;
  operational_objectives: string;
  transversal_capability: string;
  custom_capability: string;
  validation: string;
  observation_text: string;
  // YP-34 Phase 2 : auteur et personnes présentes
  written_by: string;
  present_people: string;
  important_for_replacement: boolean | null;
  created_at: Date;
  updated_at: Date;
}

class MemoryObservationModel {
  private records: Map<number, ObservationRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: {
      user_id?: number;
      school_year_id?: number;
      class_id?: number | null | { in: number[] };
      student_id?: number;
      discipline?: string;
      validation?: string;
      student_id_in?: number[];
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<ObservationRecord[]> {
    let results = Array.from(this.records.values());

    if (args?.where?.user_id !== undefined) {
      results = results.filter((r) => r.user_id === args.where!.user_id);
    }
    if (args?.where?.school_year_id !== undefined) {
      results = results.filter((r) => r.school_year_id === args.where!.school_year_id);
    }
    if (args?.where?.class_id !== undefined) {
      // YP-78B : support de class_id: null, nombre, ou { in: [...] }.
      const filter = args.where.class_id;
      if (filter === null) {
        results = results.filter((r) => r.class_id === null);
      } else if (typeof filter === 'number') {
        results = results.filter((r) => r.class_id === filter);
      } else if (filter && typeof filter === 'object' && 'in' in filter) {
        const ids = new Set(filter.in);
        results = results.filter((r) => r.class_id !== null && ids.has(r.class_id));
      }
    }
    if (args?.where?.student_id !== undefined) {
      results = results.filter((r) => r.student_id === args.where!.student_id);
    }
    if (args?.where?.discipline !== undefined) {
      results = results.filter((r) => r.discipline === args.where!.discipline);
    }
    if (args?.where?.validation !== undefined) {
      results = results.filter((r) => r.validation === args.where!.validation);
    }
    if (args?.where?.student_id_in !== undefined) {
      const ids = new Set(args.where.student_id_in);
      results = results.filter((r) => ids.has(r.student_id));
    }

    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof ObservationRecord] as string | number;
        const bv = b[key as keyof ObservationRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<ObservationRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<ObservationRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<ObservationRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: ObservationRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<ObservationRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<ObservationRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: ObservationRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<ObservationRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

export interface AbsenceRecord {
  id: number;
  user_id: number;
  school_year_id: number | null;
  class_id: number | null;
  student_id: number;
  absence_date: string;
  day_period: string;
  start_time: string;
  end_time: string;
  reason: string;
  custom_reason: string;
  remarks: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryAbsenceModel {
  private records: Map<number, AbsenceRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: {
      user_id?: number;
      school_year_id?: number;
      class_id?: number | null | { in: number[] };
      student_id?: number;
      reason?: string;
      absence_date?: string;
      student_id_in?: number[];
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<AbsenceRecord[]> {
    let results = Array.from(this.records.values());

    if (args?.where?.user_id !== undefined) {
      results = results.filter((r) => r.user_id === args.where!.user_id);
    }
    if (args?.where?.school_year_id !== undefined) {
      results = results.filter((r) => r.school_year_id === args.where!.school_year_id);
    }
    if (args?.where?.class_id !== undefined) {
      // YP-78B : support de class_id: null, nombre, ou { in: [...] }.
      const filter = args.where.class_id;
      if (filter === null) {
        results = results.filter((r) => r.class_id === null);
      } else if (typeof filter === 'number') {
        results = results.filter((r) => r.class_id === filter);
      } else if (filter && typeof filter === 'object' && 'in' in filter) {
        const ids = new Set(filter.in);
        results = results.filter((r) => r.class_id !== null && ids.has(r.class_id));
      }
    }
    if (args?.where?.student_id !== undefined) {
      results = results.filter((r) => r.student_id === args.where!.student_id);
    }
    if (args?.where?.reason !== undefined) {
      results = results.filter((r) => r.reason === args.where!.reason);
    }
    if (args?.where?.absence_date !== undefined) {
      results = results.filter((r) => r.absence_date === args.where!.absence_date);
    }
    if (args?.where?.student_id_in !== undefined) {
      const ids = new Set(args.where.student_id_in);
      results = results.filter((r) => ids.has(r.student_id));
    }

    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof AbsenceRecord] as string | number;
        const bv = b[key as keyof AbsenceRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<AbsenceRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<AbsenceRecord, 'id' | 'created_at' | 'updated_at'> & { day_period?: string } }): Promise<AbsenceRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: AbsenceRecord = { id, ...data, day_period: data.day_period ?? 'full', created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<AbsenceRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<AbsenceRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: AbsenceRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<AbsenceRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

export interface HomeworkRecord {
  id: number;
  user_id: number;
  school_year_id: number | null;
  class_id: number | null;
  week_start: string;
  day_of_week: string;
  discipline: string;
  custom_discipline: string;
  content: string;
  homework_type: string;
  bg_color: string;
  border_color: string;
  teacher_notes: string;
  differentiations: unknown;
  tracking: unknown;
  carried_over: boolean;
  created_at: Date;
  updated_at: Date;
}

class MemoryHomeworkModel {
  private records: Map<number, HomeworkRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: {
      user_id?: number;
      school_year_id?: number;
      class_id?: number | null | { in: number[] };
      week_start?: string | { lt: string };
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<HomeworkRecord[]> {
    let results = Array.from(this.records.values());

    if (args?.where?.user_id !== undefined) {
      results = results.filter((r) => r.user_id === args.where!.user_id);
    }
    if (args?.where?.school_year_id !== undefined) {
      results = results.filter((r) => r.school_year_id === args.where!.school_year_id);
    }
    if (args?.where?.class_id !== undefined) {
      // YP-75b/YP-78A : support de class_id: null, nombre, ou { in: [...] }.
      const filter = args.where.class_id;
      if (filter === null) {
        results = results.filter((r) => r.class_id === null);
      } else if (typeof filter === 'number') {
        results = results.filter((r) => r.class_id === filter);
      } else if (filter && typeof filter === 'object' && 'in' in filter) {
        const ids = new Set(filter.in);
        results = results.filter((r) => r.class_id !== null && ids.has(r.class_id));
      }
    }
    if (args?.where?.week_start !== undefined) {
      const ws = args.where.week_start;
      if (typeof ws === 'string') {
        results = results.filter((r) => r.week_start === ws);
      } else if (ws && typeof ws === 'object' && 'lt' in ws) {
        results = results.filter((r) => r.week_start < ws.lt);
      }
    }

    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof HomeworkRecord] as string | number;
        const bv = b[key as keyof HomeworkRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<HomeworkRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<HomeworkRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<HomeworkRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: HomeworkRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<HomeworkRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<HomeworkRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: HomeworkRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<HomeworkRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

export interface HomeworkOverrideRecord {
  id: number;
  user_id: number;
  homework_id: number;
  student_id: number;
  content: string;
  remarks: string;
  is_hidden: boolean;
  created_at: Date;
  updated_at: Date;
}

class MemoryHomeworkOverrideModel {
  private records: Map<number, HomeworkOverrideRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { user_id?: number; student_id?: number; homework_id_in?: number[]; homework_id?: number | { in: number[] } };
  }): Promise<HomeworkOverrideRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.student_id !== undefined) results = results.filter((r) => r.student_id === args.where!.student_id);
    if (args?.where?.homework_id_in !== undefined) {
      const ids = new Set(args.where.homework_id_in);
      results = results.filter((r) => ids.has(r.homework_id));
    }
    if (args?.where?.homework_id !== undefined) {
      const hwId = args.where.homework_id;
      if (typeof hwId === 'number') {
        results = results.filter((r) => r.homework_id === hwId);
      } else if (hwId && typeof hwId === 'object' && 'in' in hwId) {
        const ids = new Set(hwId.in);
        results = results.filter((r) => ids.has(r.homework_id));
      }
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number; homework_id_student_id?: { homework_id: number; student_id: number } } }): Promise<HomeworkOverrideRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    if (where.homework_id_student_id) {
      return Array.from(this.records.values()).find(
        (r) => r.homework_id === where.homework_id_student_id!.homework_id && r.student_id === where.homework_id_student_id!.student_id
      ) ?? null;
    }
    return null;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<HomeworkOverrideRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<HomeworkOverrideRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: HomeworkOverrideRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async upsert(args: {
    where: { homework_id_student_id: { homework_id: number; student_id: number } };
    create: Omit<HomeworkOverrideRecord, 'id' | 'created_at' | 'updated_at'>;
    update: Partial<Omit<HomeworkOverrideRecord, 'id' | 'created_at' | 'updated_at'>>;
  }): Promise<HomeworkOverrideRecord> {
    const existing = await this.findUnique({ where: args.where });
    if (existing) {
      const updated: HomeworkOverrideRecord = { ...existing, ...args.update, updated_at: new Date() };
      this.records.set(existing.id, updated);
      return updated;
    }
    const id = this.nextId++;
    const now = new Date();
    const record: HomeworkOverrideRecord = { id, ...args.create, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async delete({ where }: { where: { id: number } }): Promise<HomeworkOverrideRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }

  async deleteMany(args?: { where?: { homework_id?: number; student_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    for (const [id, record] of this.records) {
      if (args?.where?.homework_id !== undefined && record.homework_id !== args.where.homework_id) continue;
      if (args?.where?.student_id !== undefined && record.student_id !== args.where.student_id) continue;
      this.records.delete(id);
      count++;
    }
    return { count };
  }
}

export interface HomeworkFicheOptionsRecord {
  id: number;
  user_id: number;
  class_id: number;
  week_start: string;
  parent_remarks: boolean;
  student_remarks: boolean;
  teacher_signature: boolean;
  student_signature: boolean;
  parent_signature: boolean;
  created_at: Date;
  updated_at: Date;
}

class MemoryHomeworkFicheOptionsModel {
  private records: Map<number, HomeworkFicheOptionsRecord> = new Map();
  private nextId = 1;

  async findUnique({ where }: { where: { class_id_week_start?: { class_id: number; week_start: string }; id?: number } }): Promise<HomeworkFicheOptionsRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    if (where.class_id_week_start) {
      return Array.from(this.records.values()).find(
        (r) => r.class_id === where.class_id_week_start!.class_id && r.week_start === where.class_id_week_start!.week_start
      ) ?? null;
    }
    return null;
  }

  async upsert(args: {
    where: { class_id_week_start: { class_id: number; week_start: string } };
    create: Omit<HomeworkFicheOptionsRecord, 'id' | 'created_at' | 'updated_at'>;
    update: Partial<Omit<HomeworkFicheOptionsRecord, 'id' | 'created_at' | 'updated_at'>>;
  }): Promise<HomeworkFicheOptionsRecord> {
    const existing = await this.findUnique({ where: args.where });
    if (existing) {
      const updated: HomeworkFicheOptionsRecord = { ...existing, ...args.update, updated_at: new Date() };
      this.records.set(existing.id, updated);
      return updated;
    }
    const id = this.nextId++;
    const now = new Date();
    const record: HomeworkFicheOptionsRecord = { id, ...args.create, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }
}

export interface HomeworkStudentWeekRecord {
  id: number;
  user_id: number;
  class_id: number;
  student_id: number;
  week_start: string;
  remarks: string;
  parent_remarks: boolean;
  student_remarks: boolean;
  teacher_signature: boolean;
  student_signature: boolean;
  parent_signature: boolean;
  created_at: Date;
  updated_at: Date;
}

class MemoryHomeworkStudentWeekModel {
  private records: Map<number, HomeworkStudentWeekRecord> = new Map();
  private nextId = 1;

  async findMany(args?: { where?: { class_id?: number; student_id?: number; week_start?: string } }): Promise<HomeworkStudentWeekRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.class_id !== undefined) results = results.filter((r) => r.class_id === args.where!.class_id);
    if (args?.where?.student_id !== undefined) results = results.filter((r) => r.student_id === args.where!.student_id);
    if (args?.where?.week_start !== undefined) results = results.filter((r) => r.week_start === args.where!.week_start);
    return results;
  }

  async findUnique({ where }: { where: { class_id_student_id_week_start?: { class_id: number; student_id: number; week_start: string }; id?: number } }): Promise<HomeworkStudentWeekRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    if (where.class_id_student_id_week_start) {
      const c = where.class_id_student_id_week_start;
      return Array.from(this.records.values()).find(
        (r) => r.class_id === c.class_id && r.student_id === c.student_id && r.week_start === c.week_start
      ) ?? null;
    }
    return null;
  }

  async upsert(args: {
    where: { class_id_student_id_week_start: { class_id: number; student_id: number; week_start: string } };
    create: Omit<HomeworkStudentWeekRecord, 'id' | 'created_at' | 'updated_at'>;
    update: Partial<Omit<HomeworkStudentWeekRecord, 'id' | 'created_at' | 'updated_at'>>;
  }): Promise<HomeworkStudentWeekRecord> {
    const existing = await this.findUnique({ where: args.where });
    if (existing) {
      const updated: HomeworkStudentWeekRecord = { ...existing, ...args.update, updated_at: new Date() };
      this.records.set(existing.id, updated);
      return updated;
    }
    const id = this.nextId++;
    const now = new Date();
    const record: HomeworkStudentWeekRecord = { id, ...args.create, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async delete({ where }: { where: { id: number } }): Promise<HomeworkStudentWeekRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

export interface TrackingRecord {
  id: number;
  user_id: number;
  school_year_id: number | null;
  class_id: number | null;
  student_id: number;
  title: string;
  description: string;
  tracking_date: string;
  status: string;
  custom_status_label: string;
  source: string;
  source_homework_id: number | null;
  discipline: string;
  custom_discipline: string;
  per_objectives: unknown;
  operational_objectives: string;
  written_by: string;
  present_people: string;
  important_for_replacement: boolean | null;
  created_at: Date;
  updated_at: Date;
}

class MemoryTrackingModel {
  private records: Map<number, TrackingRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: {
      user_id?: number;
      school_year_id?: number;
      class_id?: number | null | { in: number[] };
      student_id?: number;
      status?: string;
      source?: string;
      student_id_in?: number[];
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<TrackingRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.school_year_id !== undefined) results = results.filter((r) => r.school_year_id === args.where!.school_year_id);
    if (args?.where?.class_id !== undefined) {
      // YP-78B : support de class_id: null, nombre, ou { in: [...] }.
      const filter = args.where.class_id;
      if (filter === null) {
        results = results.filter((r) => r.class_id === null);
      } else if (typeof filter === 'number') {
        results = results.filter((r) => r.class_id === filter);
      } else if (filter && typeof filter === 'object' && 'in' in filter) {
        const ids = new Set(filter.in);
        results = results.filter((r) => r.class_id !== null && ids.has(r.class_id));
      }
    }
    if (args?.where?.student_id !== undefined) results = results.filter((r) => r.student_id === args.where!.student_id);
    if (args?.where?.status !== undefined) results = results.filter((r) => r.status === args.where!.status);
    if (args?.where?.source !== undefined) results = results.filter((r) => r.source === args.where!.source);
    if (args?.where?.student_id_in !== undefined) {
      const ids = new Set(args.where.student_id_in);
      results = results.filter((r) => ids.has(r.student_id));
    }
    if (args?.orderBy) {
      for (const [key, dir] of Object.entries(args.orderBy)) {
        results.sort((a, b) => {
          const av = (a as unknown as Record<string, string>)[key];
          const bv = (b as unknown as Record<string, string>)[key];
          if (av === bv) return 0;
          const cmp = av < bv ? -1 : 1;
          return dir === 'desc' ? -cmp : cmp;
        });
      }
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<TrackingRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create(args: { data: Omit<TrackingRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<TrackingRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: TrackingRecord = { id, ...args.data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<TrackingRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<TrackingRecord> {
    const existing = this.records.get(where.id);
    if (!existing) throw new Error('Record not found');
    const updated: TrackingRecord = { ...existing, ...data, updated_at: new Date() };
    this.records.set(where.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<TrackingRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

export interface ScheduleExceptionRecord {
  id: number;
  user_id: number;
  school_year_id: number | null;
  scope?: string; // 'personal' | 'class' — dérivé de class_id, pas une colonne
  title: string;
  type: string;
  custom_type: string;
  start_date: string;
  end_date: string;
  all_day: boolean;
  start_time: string;
  end_time: string;
  class_id: number | null;
  location: string;
  description: string;
  affects_slots: boolean;
  color: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryScheduleExceptionModel {
  private records: Map<number, ScheduleExceptionRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { user_id?: number; school_year_id?: number; class_id?: number | { in?: number[] }; scope?: string };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<ScheduleExceptionRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) {
      results = results.filter((r) => r.user_id === args.where!.user_id);
    }
    if (args?.where?.school_year_id !== undefined) {
      results = results.filter((r) => r.school_year_id === args.where!.school_year_id);
    }
    if (args?.where?.class_id !== undefined) {
      const filter = args.where.class_id;
      if (typeof filter === 'number') {
        results = results.filter((r) => r.class_id === filter);
      } else if (filter.in !== undefined) {
        const ids = new Set(filter.in);
        results = results.filter((r) => r.class_id !== null && ids.has(r.class_id));
      }
    }
    if (args?.where?.scope !== undefined) {
      results = results.filter((r) => r.scope === args.where!.scope);
    }
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof ScheduleExceptionRecord] as string | number;
        const bv = b[key as keyof ScheduleExceptionRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<ScheduleExceptionRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<ScheduleExceptionRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<ScheduleExceptionRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: ScheduleExceptionRecord = {
      id,
      ...data,
      scope: data.scope ?? (data.class_id !== null && data.class_id !== undefined ? 'class' : 'personal'),
      created_at: now,
      updated_at: now,
    };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<ScheduleExceptionRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<ScheduleExceptionRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: ScheduleExceptionRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<ScheduleExceptionRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

export interface EvaluationRecord {
  id: number;
  user_id: number;
  school_year_id: number | null;
  class_id: number;
  title: string;
  discipline: string;
  custom_discipline: string;
  evaluation_type: string;
  evaluation_date: string;
  coefficient: number;
  semester: number;
  remarks: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryEvaluationModel {
  private records: Map<number, EvaluationRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { user_id?: number; school_year_id?: number; class_id?: number | null | { in: number[] } };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<EvaluationRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.school_year_id !== undefined) results = results.filter((r) => r.school_year_id === args.where!.school_year_id);
    if (args?.where?.class_id !== undefined) {
      // YP-75b/YP-78A : support de class_id: null, nombre, ou { in: [...] }.
      const filter = args.where.class_id;
      if (filter === null) {
        results = results.filter((r) => r.class_id === null);
      } else if (typeof filter === 'number') {
        results = results.filter((r) => r.class_id === filter);
      } else if (filter && typeof filter === 'object' && 'in' in filter) {
        const ids = new Set(filter.in);
        results = results.filter((r) => r.class_id !== null && ids.has(r.class_id));
      }
    }
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof EvaluationRecord] as string | number;
        const bv = b[key as keyof EvaluationRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<EvaluationRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async count(args?: { where?: { class_id?: number } }): Promise<number> {
    let results = Array.from(this.records.values());
    if (args?.where?.class_id !== undefined) results = results.filter((r) => r.class_id === args.where!.class_id);
    return results.length;
  }

  async create({ data }: { data: Omit<EvaluationRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<EvaluationRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: EvaluationRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<EvaluationRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<EvaluationRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: EvaluationRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<EvaluationRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

export interface GradeRecord {
  id: number;
  evaluation_id: number;
  student_id: number;
  score: number;
  appreciation: string;
  remark: string;
  status: string;
  adapted: boolean;
  created_at: Date;
  updated_at: Date;
}

class MemoryGradeModel {
  private records: Map<number, GradeRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { evaluation_id?: number; student_id?: number };
  }): Promise<GradeRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.evaluation_id !== undefined) results = results.filter((r) => r.evaluation_id === args.where!.evaluation_id);
    if (args?.where?.student_id !== undefined) results = results.filter((r) => r.student_id === args.where!.student_id);
    return results;
  }

  async findUnique({ where }: { where: { id?: number; evaluation_id_student_id?: { evaluation_id: number; student_id: number } } }): Promise<GradeRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    if (where.evaluation_id_student_id) {
      const { evaluation_id, student_id } = where.evaluation_id_student_id;
      return Array.from(this.records.values()).find((r) => r.evaluation_id === evaluation_id && r.student_id === student_id) ?? null;
    }
    return null;
  }

  async create({ data }: { data: Omit<GradeRecord, 'id' | 'created_at' | 'updated_at'> & { status?: string; adapted?: boolean; appreciation?: string } }): Promise<GradeRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: GradeRecord = { ...data, id, status: data.status ?? 'graded', adapted: data.adapted ?? false, appreciation: data.appreciation ?? '', created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<GradeRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<GradeRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: GradeRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<GradeRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }

  async deleteMany({ where }: { where: { evaluation_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.evaluation_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.evaluation_id === where.evaluation_id) {
          this.records.delete(id);
          count++;
        }
      }
    }
    return { count };
  }
}

export interface StudentContactRecord {
  id: number;
  user_id: number;
  school_year_id: number | null;
  student_id: number;
  gender: string;
  lastname: string;
  firstname: string;
  relationship: string;
  birthdate: string;
  parental_authority: boolean;
  avs_number: string;
  nationality: string;
  residence_country: string;
  commune: string;
  npa: string;
  street: string;
  street_number: string;
  address_complement: string;
  phone_private: string;
  phone_work: string;
  email_private: string;
  email_work: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryStudentContactModel {
  private records: Map<number, StudentContactRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { user_id?: number; student_id?: number; school_year_id?: number };
  }): Promise<StudentContactRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.student_id !== undefined) results = results.filter((r) => r.student_id === args.where!.student_id);
    if (args?.where?.school_year_id !== undefined) results = results.filter((r) => r.school_year_id === args.where!.school_year_id);
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<StudentContactRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<StudentContactRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<StudentContactRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: StudentContactRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<StudentContactRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<StudentContactRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: StudentContactRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<StudentContactRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }

  async deleteMany({ where }: { where: { student_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.student_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.student_id === where.student_id) { this.records.delete(id); count++; }
      }
    }
    return { count };
  }
}

export interface StudentSupportRecord {
  id: number;
  user_id: number;
  school_year_id: number | null;
  student_id: number;
  support_type: string;
  enabled: boolean;
  start_date: string;
  status: string;
  reference_person: string;
  remarks: string;
  extra_time: boolean;
  extra_time_minutes: number;
  computer: boolean;
  instructions_reread: boolean;
  instructions_reformulated: boolean;
  extra_material: boolean;
  extra_material_desc: string;
  differentiated_format: boolean;
  differentiated_format_desc: string;
  adult_dictation: boolean;
  other: boolean;
  other_desc: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryStudentSupportModel {
  private records: Map<number, StudentSupportRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { user_id?: number; student_id?: number; school_year_id?: number; support_type?: string };
  }): Promise<StudentSupportRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.student_id !== undefined) results = results.filter((r) => r.student_id === args.where!.student_id);
    if (args?.where?.school_year_id !== undefined) results = results.filter((r) => r.school_year_id === args.where!.school_year_id);
    if (args?.where?.support_type !== undefined) results = results.filter((r) => r.support_type === args.where!.support_type);
    return results;
  }

  async findUnique({ where }: { where: { id?: number; student_id_school_year_id_support_type?: { student_id: number; school_year_id: number | null; support_type: string } } }): Promise<StudentSupportRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    if (where.student_id_school_year_id_support_type) {
      const { student_id, school_year_id, support_type } = where.student_id_school_year_id_support_type;
      return Array.from(this.records.values()).find(
        (r) => r.student_id === student_id && r.school_year_id === school_year_id && r.support_type === support_type
      ) ?? null;
    }
    return null;
  }

  async create({ data }: { data: Omit<StudentSupportRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<StudentSupportRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: StudentSupportRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<StudentSupportRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<StudentSupportRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: StudentSupportRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<StudentSupportRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }

  async deleteMany({ where }: { where: { student_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.student_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.student_id === where.student_id) { this.records.delete(id); count++; }
      }
    }
    return { count };
  }
}

// YP-68 : bilans des capacités transversales (stockage en mémoire, dev sans base)
export interface StudentCapabilityReportRecord {
  id: number;
  user_id: number;
  school_year_id: number | null;
  student_id: number;
  semester: number;
  report_date: string;
  title: string;
  author: string;
  communication: string;
  collaboration: string;
  critical_thinking: string;
  creative_thinking: string;
  reflective_approach: string;
  learning_strategies: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryStudentCapabilityReportModel {
  private records: Map<number, StudentCapabilityReportRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { user_id?: number; student_id?: number | { in: number[] }; school_year_id?: number };
  }): Promise<StudentCapabilityReportRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.student_id !== undefined) {
      // YP-78C : support de student_id: nombre ou { in: [...] }.
      const filter = args.where.student_id;
      if (typeof filter === 'number') {
        results = results.filter((r) => r.student_id === filter);
      } else if (filter && typeof filter === 'object' && 'in' in filter) {
        const ids = new Set(filter.in);
        results = results.filter((r) => ids.has(r.student_id));
      }
    }
    if (args?.where?.school_year_id !== undefined) results = results.filter((r) => r.school_year_id === args.where!.school_year_id);
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<StudentCapabilityReportRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<StudentCapabilityReportRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<StudentCapabilityReportRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: StudentCapabilityReportRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<StudentCapabilityReportRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<StudentCapabilityReportRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: StudentCapabilityReportRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<StudentCapabilityReportRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }

  async deleteMany({ where }: { where: { student_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.student_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.student_id === where.student_id) { this.records.delete(id); count++; }
      }
    }
    return { count };
  }
}

// YP-92B : bilans comportementaux (fiche élève, historique multi-années).
export interface BehaviorReportRecord {
  id: number;
  user_id: number;
  school_year_id: number | null;
  student_id: number;
  class_id: number | null;
  report_date: string;
  type: string;
  content: string;
  author: string;
  important_for_replacement: boolean | null;
  created_at: Date;
  updated_at: Date;
}

class MemoryBehaviorReportModel {
  private records: Map<number, BehaviorReportRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { user_id?: number; student_id?: number | { in: number[] }; school_year_id?: number };
  }): Promise<BehaviorReportRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.student_id !== undefined) {
      const filter = args.where.student_id;
      if (typeof filter === 'number') {
        results = results.filter((r) => r.student_id === filter);
      } else if (filter && typeof filter === 'object' && 'in' in filter) {
        const ids = new Set(filter.in);
        results = results.filter((r) => ids.has(r.student_id));
      }
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<BehaviorReportRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<BehaviorReportRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<BehaviorReportRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: BehaviorReportRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<BehaviorReportRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<BehaviorReportRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: BehaviorReportRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<BehaviorReportRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }

  async deleteMany({ where }: { where: { student_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.student_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.student_id === where.student_id) { this.records.delete(id); count++; }
      }
    }
    return { count };
  }
}

// YP-93C : notifications collaboratives ciblées.
export interface CollaborationNotificationRecord {
  id: number;
  recipient_user_id: number;
  sender_user_id: number;
  class_id: number;
  student_id: number | null;
  module: string;
  record_id: number;
  action: string;
  title: string;
  body: string;
  link: string | null;
  idempotency_key: string | null;
  read_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface CollaborationNotificationWhere {
  recipient_user_id?: number;
  read_at?: Date | null;
  sender_user_id?: number;
  module?: string;
  record_id?: number;
  idempotency_key?: string;
}

class MemoryCollaborationNotificationModel {
  private records: Map<number, CollaborationNotificationRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: CollaborationNotificationWhere;
    orderBy?: { [key: string]: 'asc' | 'desc' }[];
    take?: number;
  }): Promise<CollaborationNotificationRecord[]> {
    let results = Array.from(this.records.values());
    const w = args?.where;
    if (w?.recipient_user_id !== undefined) results = results.filter((r) => r.recipient_user_id === w.recipient_user_id);
    if (w?.read_at !== undefined) {
      if (w.read_at === null) results = results.filter((r) => r.read_at === null);
      else results = results.filter((r) => r.read_at !== null);
    }
    if (w?.sender_user_id !== undefined) results = results.filter((r) => r.sender_user_id === w.sender_user_id);
    if (w?.module !== undefined) results = results.filter((r) => r.module === w.module);
    if (w?.record_id !== undefined) results = results.filter((r) => r.record_id === w.record_id);
    if (w?.idempotency_key !== undefined) results = results.filter((r) => r.idempotency_key === w.idempotency_key);

    if (args?.orderBy && args.orderBy.length > 0) {
      for (const order of args.orderBy) {
        const key = Object.keys(order)[0];
        const dir = order[key];
        results.sort((a, b) => {
          const av = (a[key as keyof CollaborationNotificationRecord] as string | number | Date | null) ?? 0;
          const bv = (b[key as keyof CollaborationNotificationRecord] as string | number | Date | null) ?? 0;
          const aVal = av instanceof Date ? av.getTime() : av;
          const bVal = bv instanceof Date ? bv.getTime() : bv;
          if (aVal < bVal) return dir === 'asc' ? -1 : 1;
          if (aVal > bVal) return dir === 'asc' ? 1 : -1;
          return 0;
        });
      }
    }

    if (args?.take !== undefined && args.take > 0) results = results.slice(0, args.take);
    return results;
  }

  async findFirst(args?: { where?: CollaborationNotificationWhere }): Promise<CollaborationNotificationRecord | null> {
    const results = await this.findMany(args);
    return results[0] ?? null;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<CollaborationNotificationRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<CollaborationNotificationRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<CollaborationNotificationRecord> {
    // YP-93H : reflète la contrainte unique MySQL (sender, recipient,
    // idempotency_key). Plusieurs clés NULL coexistent (comportement MySQL).
    if (data.idempotency_key !== null && data.idempotency_key !== undefined) {
      const dup = Array.from(this.records.values()).find(
        (r) => r.sender_user_id === data.sender_user_id
          && r.recipient_user_id === data.recipient_user_id
          && r.idempotency_key === data.idempotency_key,
      );
      if (dup) {
        const err = new Error('Unique constraint failed') as Error & { code?: string };
        err.code = 'P2002';
        throw err;
      }
    }
    const id = this.nextId++;
    const now = new Date();
    const record: CollaborationNotificationRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async createMany({ data }: { data: Omit<CollaborationNotificationRecord, 'id' | 'created_at' | 'updated_at'>[] }): Promise<{ count: number }> {
    // YP-93H : transaction sémantique — validation complète AVANT insertion,
    // puis insertion en une passe synchrone. Un doublon d'intention rejette
    // tout l'appel (aucun envoi partiel), comme MySQL avec $transaction.
    for (const item of data) {
      if (item.idempotency_key !== null && item.idempotency_key !== undefined) {
        const dup = Array.from(this.records.values()).find(
          (r) => r.sender_user_id === item.sender_user_id
            && r.recipient_user_id === item.recipient_user_id
            && r.idempotency_key === item.idempotency_key,
        );
        if (dup) {
          const err = new Error('Unique constraint failed') as Error & { code?: string };
          err.code = 'P2002';
          throw err;
        }
      }
    }
    const now = new Date();
    for (const item of data) {
      const record: CollaborationNotificationRecord = { id: this.nextId++, ...item, created_at: now, updated_at: now };
      this.records.set(record.id, record);
    }
    return { count: data.length };
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<CollaborationNotificationRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<CollaborationNotificationRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: CollaborationNotificationRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async updateMany({ where, data }: { where: CollaborationNotificationWhere; data: Partial<Pick<CollaborationNotificationRecord, 'read_at'>> }): Promise<{ count: number }> {
    let count = 0;
    for (const [id, record] of this.records) {
      const matchRecipient = where.recipient_user_id === undefined || record.recipient_user_id === where.recipient_user_id;
      const matchUnread = where.read_at === null ? record.read_at === null : true;
      if (matchRecipient && matchUnread) {
        this.records.set(id, { ...record, ...data, updated_at: new Date() });
        count++;
      }
    }
    return { count };
  }

  async delete({ where }: { where: { id: number } }): Promise<CollaborationNotificationRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

export interface CompensationRecord {
  id: number;
  user_id: number;
  school_year_id: number | null;
  evaluation_id: number;
  student_id: number;
  extra_time: boolean;
  extra_time_minutes: number;
  computer: boolean;
  instructions_reread: boolean;
  instructions_reformulated: boolean;
  extra_material: boolean;
  extra_material_desc: string;
  differentiated_format: boolean;
  differentiated_format_desc: string;
  adult_dictation: boolean;
  other: boolean;
  other_desc: string;
  general_remarks: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryCompensationModel {
  private records: Map<number, CompensationRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { user_id?: number; evaluation_id?: number; student_id?: number; school_year_id?: number };
  }): Promise<CompensationRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.evaluation_id !== undefined) results = results.filter((r) => r.evaluation_id === args.where!.evaluation_id);
    if (args?.where?.student_id !== undefined) results = results.filter((r) => r.student_id === args.where!.student_id);
    if (args?.where?.school_year_id !== undefined) results = results.filter((r) => r.school_year_id === args.where!.school_year_id);
    return results;
  }

  async findUnique({ where }: { where: { id?: number; evaluation_id_student_id?: { evaluation_id: number; student_id: number } } }): Promise<CompensationRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    if (where.evaluation_id_student_id) {
      const { evaluation_id, student_id } = where.evaluation_id_student_id;
      return Array.from(this.records.values()).find((r) => r.evaluation_id === evaluation_id && r.student_id === student_id) ?? null;
    }
    return null;
  }

  async create({ data }: { data: Omit<CompensationRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<CompensationRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: CompensationRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<CompensationRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<CompensationRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: CompensationRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<CompensationRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }

  async deleteMany({ where }: { where: { evaluation_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.evaluation_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.evaluation_id === where.evaluation_id) {
          this.records.delete(id);
          count++;
        }
      }
    }
    return { count };
  }
}

export interface DashboardPreferenceRecord {
  id: number;
  user_id: number;
  /** YP-96B : 0 = compte principal, > 0 = identifiant de l'Alias. */
  alias_id: number;
  widgets: unknown;
  background: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryDashboardPreferenceModel {
  private records: Map<number, DashboardPreferenceRecord> = new Map();
  private nextId = 1;

  async findMany(): Promise<DashboardPreferenceRecord[]> {
    return Array.from(this.records.values());
  }

  async findUnique({ where }: { where: { id?: number; user_id?: number; user_id_alias_id?: { user_id: number; alias_id: number } } }): Promise<DashboardPreferenceRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    if (where.user_id_alias_id !== undefined) {
      return Array.from(this.records.values()).find(
        (r) => r.user_id === where.user_id_alias_id!.user_id && r.alias_id === where.user_id_alias_id!.alias_id,
      ) ?? null;
    }
    if (where.user_id !== undefined) {
      return Array.from(this.records.values()).find((r) => r.user_id === where.user_id) ?? null;
    }
    return null;
  }

  async create({ data }: { data: Omit<DashboardPreferenceRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<DashboardPreferenceRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: DashboardPreferenceRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async upsert({
    where,
    create,
    update,
  }: {
    where: { user_id: number; user_id_alias_id?: { user_id: number; alias_id: number } };
    create: Omit<DashboardPreferenceRecord, 'id' | 'created_at' | 'updated_at'>;
    update: Partial<Omit<DashboardPreferenceRecord, 'id' | 'created_at' | 'updated_at'>>;
  }): Promise<DashboardPreferenceRecord> {
    const keyUserId = where.user_id_alias_id?.user_id ?? where.user_id;
    const keyAliasId = where.user_id_alias_id?.alias_id ?? 0;
    const existing = Array.from(this.records.values()).find(
      (r) => r.user_id === keyUserId && r.alias_id === keyAliasId,
    );
    if (existing) {
      const updated: DashboardPreferenceRecord = { ...existing, ...update, updated_at: new Date() };
      this.records.set(existing.id, updated);
      return updated;
    }
    const id = this.nextId++;
    const now = new Date();
    const record: DashboardPreferenceRecord = { id, ...create, alias_id: keyAliasId, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async deleteMany({ where }: { where: { user_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.user_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.user_id === where.user_id) { this.records.delete(id); count++; }
      }
    }
    return { count };
  }
}

export interface PerObjectiveRecord {
  id: number;
  user_id: number;
  code: string;
  title: string;
  cycle: string;
  discipline: string;
  domain: string;
  created_at: Date;
  updated_at: Date;
}

interface PerObjectiveWhere {
  user_id?: number;
  cycle?: string;
  discipline?: string;
  domain?: string;
  OR?: { code?: { contains: string }; title?: { contains: string } }[];
}

interface PerObjectiveFindManyArgs {
  where?: PerObjectiveWhere;
  orderBy?: { [key: string]: 'asc' | 'desc' }[];
}

class MemoryPerObjectiveModel {
  private records: Map<number, PerObjectiveRecord> = new Map();
  private nextId = 1;

  async findMany(args?: PerObjectiveFindManyArgs): Promise<PerObjectiveRecord[]> {
    let results = Array.from(this.records.values());

    const w = args?.where;
    if (w?.user_id !== undefined) results = results.filter((r) => r.user_id === w.user_id);
    if (w?.cycle !== undefined) results = results.filter((r) => r.cycle === w.cycle);
    if (w?.discipline !== undefined) results = results.filter((r) => r.discipline === w.discipline);
    if (w?.domain !== undefined) results = results.filter((r) => r.domain === w.domain);
    if (w?.OR !== undefined) {
      results = results.filter((r) =>
        w.OR!.some((cond) => {
          if (cond.code?.contains !== undefined) return r.code.includes(cond.code.contains);
          if (cond.title?.contains !== undefined) return r.title.includes(cond.title.contains);
          return false;
        }),
      );
    }

    if (args?.orderBy && args.orderBy.length > 0) {
      for (const order of args.orderBy) {
        const key = Object.keys(order)[0];
        const dir = order[key];
        results.sort((a, b) => {
          const av = a[key as keyof PerObjectiveRecord] as string | number;
          const bv = b[key as keyof PerObjectiveRecord] as string | number;
          if (av < bv) return dir === 'asc' ? -1 : 1;
          if (av > bv) return dir === 'asc' ? 1 : -1;
          return 0;
        });
      }
    }

    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<PerObjectiveRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<PerObjectiveRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<PerObjectiveRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: PerObjectiveRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<PerObjectiveRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<PerObjectiveRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: PerObjectiveRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<PerObjectiveRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

export interface ShareRecord {
  id: number;
  owner_user_id: number;
  recipient_user_id: number;
  school_year_id: number | null;
  target_school_year_id: number | null;
  permission: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryShareModel {
  private records: Map<number, ShareRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: {
      owner_user_id?: number;
      recipient_user_id?: number;
      school_year_id?: number | null;
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<ShareRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.owner_user_id !== undefined) {
      results = results.filter((r) => r.owner_user_id === args.where!.owner_user_id);
    }
    if (args?.where?.recipient_user_id !== undefined) {
      results = results.filter((r) => r.recipient_user_id === args.where!.recipient_user_id);
    }
    if (args?.where?.school_year_id !== undefined) {
      if (args.where.school_year_id === null) {
        results = results.filter((r) => r.school_year_id === null);
      } else {
        results = results.filter((r) => r.school_year_id === args.where!.school_year_id);
      }
    }
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof ShareRecord] as string | number;
        const bv = b[key as keyof ShareRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<ShareRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<ShareRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<ShareRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: ShareRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<ShareRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<ShareRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: ShareRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<ShareRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

export interface ShareClassRecord {
  id: number;
  share_id: number;
  class_id: number;
}

class MemoryShareClassModel {
  private records: Map<number, ShareClassRecord> = new Map();
  private nextId = 1;

  async findMany(args?: { where?: { share_id?: number | { in?: number[] }; class_id?: number | { in?: number[] } } }): Promise<ShareClassRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.share_id !== undefined) {
      const filter = args.where.share_id;
      if (typeof filter === 'number') {
        results = results.filter((r) => r.share_id === filter);
      } else if (filter.in !== undefined) {
        const ids = new Set(filter.in);
        results = results.filter((r) => ids.has(r.share_id));
      }
    }
    if (args?.where?.class_id !== undefined) {
      const filter = args.where.class_id;
      if (typeof filter === 'number') {
        results = results.filter((r) => r.class_id === filter);
      } else if (filter.in !== undefined) {
        const ids = new Set(filter.in);
        results = results.filter((r) => ids.has(r.class_id));
      }
    }
    return results;
  }

  async create({ data }: { data: Omit<ShareClassRecord, 'id'> }): Promise<ShareClassRecord> {
    const id = this.nextId++;
    const record: ShareClassRecord = { id, ...data };
    this.records.set(id, record);
    return record;
  }

  async deleteMany({ where }: { where: { share_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.share_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.share_id === where.share_id) {
          this.records.delete(id);
          count++;
        }
      }
    }
    return { count };
  }
}

export interface ShareModuleRecord {
  id: number;
  share_id: number;
  module: string;
  permission: string;
}

class MemoryShareModuleModel {
  private records: Map<number, ShareModuleRecord> = new Map();
  private nextId = 1;

  async findMany(args?: { where?: { share_id?: number } }): Promise<ShareModuleRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.share_id !== undefined) {
      results = results.filter((r) => r.share_id === args.where!.share_id);
    }
    return results;
  }

  async create({ data }: { data: Omit<ShareModuleRecord, 'id'> }): Promise<ShareModuleRecord> {
    const id = this.nextId++;
    const record: ShareModuleRecord = { id, ...data };
    this.records.set(id, record);
    return record;
  }

  async deleteMany({ where }: { where: { share_id?: number } }): Promise<{ count: number }> {
    let count = 0;
    if (where.share_id !== undefined) {
      for (const [id, record] of this.records) {
        if (record.share_id === where.share_id) {
          this.records.delete(id);
          count++;
        }
      }
    }
    return { count };
  }
}

export interface StudentArchiveRecord {
  id: number;
  student_id: number;
  user_id: number;
  school_year_name: string;
  source_year_start_date: string;
  source_year_end_date: string;
  data: unknown;
  summary: unknown;
  imported_at: Date;
}

class MemoryStudentArchiveModel {
  private records: Map<number, StudentArchiveRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { student_id?: number; user_id?: number };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<StudentArchiveRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.student_id !== undefined) {
      results = results.filter((r) => r.student_id === args.where!.student_id);
    }
    if (args?.where?.user_id !== undefined) {
      results = results.filter((r) => r.user_id === args.where!.user_id);
    }
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof StudentArchiveRecord] as string | number;
        const bv = b[key as keyof StudentArchiveRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<StudentArchiveRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<StudentArchiveRecord, 'id' | 'imported_at'> }): Promise<StudentArchiveRecord> {
    const id = this.nextId++;
    const record: StudentArchiveRecord = { id, ...data, imported_at: new Date() };
    this.records.set(id, record);
    return record;
  }

  async delete({ where }: { where: { id: number } }): Promise<StudentArchiveRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(where.id);
    return record;
  }
}

export interface StudentDocumentRecord {
  id: number;
  student_id: number;
  user_id: number;
  name: string;
  file_type: string;
  mime_type: string;
  size_bytes: number;
  content_base64: string;
  archive_id: number | null;
  created_at: Date;
  updated_at: Date;
}

class MemoryStudentDocumentModel {
  private records: Map<number, StudentDocumentRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { student_id?: number; archive_id?: number | null };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<StudentDocumentRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.student_id !== undefined) {
      results = results.filter((r) => r.student_id === args.where!.student_id);
    }
    if (args?.where?.archive_id !== undefined) {
      const aid = args.where.archive_id;
      results = results.filter((r) => r.archive_id === aid);
    }
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof StudentDocumentRecord] as string | number;
        const bv = b[key as keyof StudentDocumentRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<StudentDocumentRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<StudentDocumentRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<StudentDocumentRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: StudentDocumentRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async delete({ where }: { where: { id: number } }): Promise<StudentDocumentRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(where.id);
    return record;
  }
}

export interface ReminderRecord {
  id: number;
  user_id: number;
  title: string;
  description: string;
  reminder_date: string;
  reminder_time: string;
  class_id: number | null;
  schedule_id: number | null;
  slot_id: string | null;
  source: string;
  triggered: boolean;
  created_at: Date;
  updated_at: Date;
}

class MemoryReminderModel {
  private records: Map<number, ReminderRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: {
      user_id?: number;
      class_id?: number | { in?: number[] };
      class_id_in?: number[];
      reminder_date?: string;
      source?: string;
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<ReminderRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.class_id !== undefined) {
      const filter = args.where.class_id;
      if (typeof filter === 'number') {
        results = results.filter((r) => r.class_id === filter);
      } else if (filter.in !== undefined) {
        const ids = new Set(filter.in);
        results = results.filter((r) => r.class_id !== null && ids.has(r.class_id));
      }
    }
    if (args?.where?.class_id_in !== undefined) {
      const ids = new Set(args.where.class_id_in);
      results = results.filter((r) => r.class_id !== null && ids.has(r.class_id));
    }
    if (args?.where?.reminder_date !== undefined) results = results.filter((r) => r.reminder_date === args.where!.reminder_date);
    if (args?.where?.source !== undefined) results = results.filter((r) => r.source === args.where!.source);
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof ReminderRecord] as string | number;
        const bv = b[key as keyof ReminderRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<ReminderRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<ReminderRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<ReminderRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: ReminderRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<ReminderRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<ReminderRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: ReminderRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(where.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<ReminderRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(where.id);
    return record;
  }
}

// ─── Todo Task Model (widget To-do list) ────────────────────────────
export interface TodoTaskRecord {
  id: number;
  user_id: number;
  title: string;
  done: boolean;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

class MemoryTodoTaskModel {
  private records: Map<number, TodoTaskRecord> = new Map();
  private nextId = 1;

  async findFirst(args?: Parameters<MemoryTodoTaskModel['findMany']>[0]): Promise<TodoTaskRecord | null> {
    const results = await this.findMany(args);
    return results[0] ?? null;
  }

  async findMany(args?: {
    where?: {
      user_id?: number;
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<TodoTaskRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((t) => t.user_id === args.where!.user_id);
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof TodoTaskRecord] as string | number;
        const bv = b[key as keyof TodoTaskRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<TodoTaskRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<TodoTaskRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<TodoTaskRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: TodoTaskRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<TodoTaskRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<TodoTaskRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: TodoTaskRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(where.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<TodoTaskRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(where.id);
    return record;
  }
}

// ─── Interview Model (onglet Entretien, YP-36 Phase 1) ──────────────
export interface InterviewRecord {
  id: number;
  user_id: number;
  student_id: number;
  class_id: number | null;
  interview_date: string;
  interview_time: string;
  main_subject: string;
  present_people: string;
  purposes: string;
  report: string;
  important_for_replacement: boolean | null;
  // YP-94G : provenance passation (auteur historique + clé d'idempotence)
  source_author?: string | null;
  passation_key?: string | null;
  created_at: Date;
  updated_at: Date;
}

class MemoryInterviewModel {
  private records: Map<number, InterviewRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { user_id?: number; student_id?: number; class_id?: number };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<InterviewRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.student_id !== undefined) results = results.filter((r) => r.student_id === args.where!.student_id);
    if (args?.where?.class_id !== undefined) results = results.filter((r) => r.class_id === args.where!.class_id);
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof InterviewRecord] as string | number;
        const bv = b[key as keyof InterviewRecord] as string | number;
        if (av === bv) return 0;
        const cmp = av < bv ? -1 : 1;
        return dir === 'desc' ? -cmp : cmp;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<InterviewRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<InterviewRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<InterviewRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: InterviewRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<InterviewRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<InterviewRecord> {
    const existing = this.records.get(where.id);
    if (!existing) throw new Error('Record not found');
    const updated: InterviewRecord = { ...existing, ...data, updated_at: new Date() };
    this.records.set(where.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<InterviewRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

// ─── Interview Comment Model (commentaires d'intervenants, YP-36 Phase 4) ──
export interface InterviewCommentRecord {
  id: number;
  interview_id: number;
  user_id: number;
  author: string;
  role: string;
  comment_date: string;
  comment_time: string;
  content: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryInterviewCommentModel {
  private records: Map<number, InterviewCommentRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { user_id?: number; interview_id?: number };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<InterviewCommentRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.interview_id !== undefined) results = results.filter((r) => r.interview_id === args.where!.interview_id);
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof InterviewCommentRecord] as string | number;
        const bv = b[key as keyof InterviewCommentRecord] as string | number;
        if (av === bv) return 0;
        const cmp = av < bv ? -1 : 1;
        return dir === 'desc' ? -cmp : cmp;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<InterviewCommentRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<InterviewCommentRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<InterviewCommentRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: InterviewCommentRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<InterviewCommentRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<InterviewCommentRecord> {
    const existing = this.records.get(where.id);
    if (!existing) throw new Error('Record not found');
    const updated: InterviewCommentRecord = { ...existing, ...data, updated_at: new Date() };
    this.records.set(where.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<InterviewCommentRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

// ─── Carnet Note Model (onglet Carnet) ───────────────────────────────
export interface CarnetNoteRecord {
  id: number;
  user_id: number;
  content: string;
  important_for_replacement: boolean | null;
  created_at: Date;
  updated_at: Date;
}

class MemoryCarnetNoteModel {
  private records: Map<number, CarnetNoteRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: {
      user_id?: number;
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<CarnetNoteRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((n) => n.user_id === args.where!.user_id);
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof CarnetNoteRecord] as string | number;
        const bv = b[key as keyof CarnetNoteRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<CarnetNoteRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Omit<CarnetNoteRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<CarnetNoteRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: CarnetNoteRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<CarnetNoteRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<CarnetNoteRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: CarnetNoteRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(where.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<CarnetNoteRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(where.id);
    return record;
  }
}

// ─── Day Summary Model (résumés de journée du Carnet) ────────────────
export interface DaySummaryRecord {
  id: number;
  user_id: number;
  summary_date: string;
  content: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryDaySummaryModel {
  private records: Map<number, DaySummaryRecord> = new Map();
  private nextId = 1;

  async findFirst(args?: Parameters<MemoryDaySummaryModel['findMany']>[0]): Promise<DaySummaryRecord | null> {
    const results = await this.findMany(args);
    return results[0] ?? null;
  }

  async findMany(args?: {
    where?: {
      user_id?: number;
      summary_date?: string;
      user_id_summary_date?: { user_id: number; summary_date: string };
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<DaySummaryRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.summary_date !== undefined) results = results.filter((r) => r.summary_date === args.where!.summary_date);
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof DaySummaryRecord] as string | number;
        const bv = b[key as keyof DaySummaryRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number; user_id_summary_date?: { user_id: number; summary_date: string } } }): Promise<DaySummaryRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    if (where.user_id_summary_date) {
      return (
        Array.from(this.records.values()).find(
          (r) => r.user_id === where.user_id_summary_date!.user_id && r.summary_date === where.user_id_summary_date!.summary_date,
        ) ?? null
      );
    }
    return null;
  }

  async create({ data }: { data: Omit<DaySummaryRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<DaySummaryRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: DaySummaryRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<DaySummaryRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<DaySummaryRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: DaySummaryRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(where.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<DaySummaryRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(where.id);
    return record;
  }
}

// ─── Class Team Member Model (équipe de classe, YP-34) ───────────────
export interface ClassTeamMemberRecord {
  id: number;
  user_id: number;
  class_id: number;
  role: string;
  name: string;
  email: string;
  // YP-95 : fiche professionnel — téléphone indicatif, jours de travail lun→ven
  phone: string;
  work_days: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryClassTeamMemberModel {
  private records: Map<number, ClassTeamMemberRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: {
      user_id?: number;
      class_id?: number;
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<ClassTeamMemberRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((m) => m.user_id === args.where!.user_id);
    if (args?.where?.class_id !== undefined) results = results.filter((m) => m.class_id === args.where!.class_id);
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof ClassTeamMemberRecord] as string | number;
        const bv = b[key as keyof ClassTeamMemberRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return results;
  }

  async createMany({ data }: { data: (Omit<ClassTeamMemberRecord, 'id' | 'created_at' | 'updated_at'> & { email?: string; phone?: string; work_days?: string })[] }): Promise<{ count: number }> {
    const now = new Date();
    for (const item of data) {
      const id = this.nextId++;
      const record: ClassTeamMemberRecord = {
        id,
        user_id: item.user_id,
        class_id: item.class_id,
        role: item.role,
        name: item.name,
        email: item.email ?? '',
        phone: item.phone ?? '',
        work_days: item.work_days ?? '',
        created_at: now,
        updated_at: now,
      };
      this.records.set(id, record);
    }
    return { count: data.length };
  }

  async deleteMany({ where }: { where: { class_id: number } }): Promise<{ count: number }> {
    let count = 0;
    for (const [id, record] of this.records) {
      if (record.class_id === where.class_id) {
        this.records.delete(id);
        count++;
      }
    }
    return { count };
  }
}

// ─── User Preference Model (server-synced prefs) ─────────────────────
export interface UserPreferenceRecord {
  id: number;
  user_id: number;
  /** YP-96B : 0 = compte principal, > 0 = identifiant de l'Alias. */
  alias_id: number;
  theme: string;
  menu_order: unknown;
  menu_hidden: unknown;
  notes_pref: unknown;
  reminders_pref: unknown;
  backup_pref: unknown;
  is_specialist: boolean | null;
  created_at: Date;
  updated_at: Date;
}

class MemoryUserPreferenceModel {
  private records: Map<number, UserPreferenceRecord> = new Map();
  private nextId = 1;

  async findMany(): Promise<UserPreferenceRecord[]> {
    return Array.from(this.records.values());
  }

  async findUnique({ where }: { where: { id?: number; user_id?: number; user_id_alias_id?: { user_id: number; alias_id: number } } }): Promise<UserPreferenceRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    if (where.user_id_alias_id !== undefined) {
      return Array.from(this.records.values()).find(
        (r) => r.user_id === where.user_id_alias_id!.user_id && r.alias_id === where.user_id_alias_id!.alias_id,
      ) ?? null;
    }
    if (where.user_id !== undefined) {
      return Array.from(this.records.values()).find((r) => r.user_id === where.user_id) ?? null;
    }
    return null;
  }

  async upsert({
    where,
    create,
    update,
  }: {
    where: { user_id: number; user_id_alias_id?: { user_id: number; alias_id: number } };
    create: Omit<UserPreferenceRecord, 'id' | 'created_at' | 'updated_at'>;
    update: Partial<Omit<UserPreferenceRecord, 'id' | 'created_at' | 'updated_at'>>;
  }): Promise<UserPreferenceRecord> {
    const keyUserId = where.user_id_alias_id?.user_id ?? where.user_id;
    const keyAliasId = where.user_id_alias_id?.alias_id ?? 0;
    let existing = Array.from(this.records.values()).find(
      (r) => r.user_id === keyUserId && r.alias_id === keyAliasId,
    );
    if (!existing && keyAliasId > 0) {
      // YP-96 : un Alias hérite initialement des préférences du compte principal (alias_id = 0).
      const owner = Array.from(this.records.values()).find((r) => r.user_id === keyUserId && r.alias_id === 0);
      if (owner) {
        const id = this.nextId++;
        const now = new Date();
        existing = { ...owner, id, alias_id: keyAliasId, created_at: now, updated_at: now };
        this.records.set(id, existing);
      }
    }
    if (existing) {
      const updated: UserPreferenceRecord = { ...existing, ...update, updated_at: new Date() };
      this.records.set(existing.id, updated);
      return updated;
    }
    const id = this.nextId++;
    const now = new Date();
    const record: UserPreferenceRecord = { id, ...create, alias_id: keyAliasId, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }
  async create({ data }: { data: Omit<UserPreferenceRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<UserPreferenceRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: UserPreferenceRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async deleteMany(): Promise<{ count: number }> {
    const count = this.records.size;
    this.records.clear();
    return { count };
  }
}

// ─── Notification Model (centre de notifications, YP-90B) ───────────
export interface NotificationRecord {
  id: number;
  title: string;
  message: string;
  type: string;
  link: string | null;
  is_pinned: boolean;
  is_mandatory: boolean;
  is_published: boolean;
  author_user_id: number | null;
  created_at: Date;
  updated_at: Date;
}

class MemoryNotificationModel {
  private records: Map<number, NotificationRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: { is_published?: boolean };
    orderBy?: { [key: string]: 'asc' | 'desc' }[];
    select?: unknown;
  }): Promise<NotificationRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.is_published !== undefined) results = results.filter((n) => n.is_published === args.where!.is_published);
    if (args?.orderBy) {
      for (let i = args.orderBy.length - 1; i >= 0; i--) {
        const key = Object.keys(args.orderBy[i])[0];
        const dir = args.orderBy[i][key];
        results.sort((a, b) => {
          const av = a[key as keyof NotificationRecord] as string | number;
          const bv = b[key as keyof NotificationRecord] as string | number;
          if (av === bv) return 0;
          const cmp = av < bv ? -1 : 1;
          return dir === 'desc' ? -cmp : cmp;
        });
      }
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number } }): Promise<NotificationRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    return null;
  }

  async create({ data }: { data: Partial<NotificationRecord> }): Promise<NotificationRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: NotificationRecord = {
      id,
      title: data.title ?? '',
      message: data.message ?? '',
      type: data.type ?? 'info',
      link: data.link ?? null,
      is_pinned: data.is_pinned ?? false,
      is_mandatory: data.is_mandatory ?? false,
      is_published: data.is_published ?? false,
      author_user_id: data.author_user_id ?? null,
      created_at: now,
      updated_at: now,
    };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<NotificationRecord> }): Promise<NotificationRecord> {
    const existing = this.records.get(where.id);
    if (!existing) throw new Error('Record not found');
    const updated: NotificationRecord = { ...existing, ...data, updated_at: new Date() };
    this.records.set(where.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<NotificationRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    return record;
  }
}

// ─── Notification Read Model (état de lecture individuel, YP-90B) ───
export interface NotificationReadRecord {
  notification_id: number;
  user_id: number;
  read_at: Date;
}

class MemoryNotificationReadModel {
  private reads: Map<string, NotificationReadRecord> = new Map();

  async findMany(args?: {
    where?: { user_id?: number };
    select?: unknown;
  }): Promise<NotificationReadRecord[]> {
    let results = Array.from(this.reads.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    return results;
  }

  async upsert(args: { where: { notification_id_user_id: { notification_id: number; user_id: number } }; update: object; create: { notification_id: number; user_id: number } }): Promise<NotificationReadRecord> {
    const { notification_id, user_id } = args.where.notification_id_user_id;
    const key = `${notification_id}:${user_id}`;
    const existing = this.reads.get(key);
    if (existing) return existing;
    const record: NotificationReadRecord = { notification_id, user_id, read_at: new Date() };
    this.reads.set(key, record);
    return record;
  }

  async createMany({ data }: { data: { notification_id: number; user_id: number }[] }): Promise<{ count: number }> {
    for (const item of data) {
      const key = `${item.notification_id}:${item.user_id}`;
      if (!this.reads.has(key)) {
        this.reads.set(key, { ...item, read_at: new Date() });
      }
    }
    return { count: data.length };
  }
}

// ─── App Setting Model (réglages globaux clé/valeur, YP-90B) ────────
export interface AppSettingRecord {
  setting_key: string;
  setting_value: string;
  updated_at: Date;
}

class MemoryAppSettingModel {
  private records: Map<string, AppSettingRecord> = new Map();

  constructor() {
    this.records.set('academy_url', { setting_key: 'academy_url', setting_value: 'https://academy.yxoria.ch', updated_at: new Date() });
  }

  async findUnique({ where }: { where: { setting_key?: string } }): Promise<AppSettingRecord | null> {
    if (where.setting_key !== undefined) return this.records.get(where.setting_key) ?? null;
    return null;
  }

  async upsert(args: { where: { setting_key: string }; update: { setting_value?: string }; create: { setting_key: string; setting_value: string } }): Promise<AppSettingRecord> {
    const existing = this.records.get(args.where.setting_key);
    if (existing) {
      const updated: AppSettingRecord = { ...existing, setting_value: args.update.setting_value ?? existing.setting_value, updated_at: new Date() };
      this.records.set(args.where.setting_key, updated);
      return updated;
    }
    const record: AppSettingRecord = { setting_key: args.create.setting_key, setting_value: args.create.setting_value, updated_at: new Date() };
    this.records.set(record.setting_key, record);
    return record;
  }
}

// ─── Replacement Report Model (Phase 8, compte-rendu de remplacement) ──
export interface ReplacementReportRecord {
  id: number;
  owner_user_id: number;
  alias_id: number;
  alias_email: string;
  report_date: string;
  summary: string;
  important_info: string;
  created_at: Date;
  updated_at: Date;
}

class MemoryReplacementReportModel {
  private records: Map<number, ReplacementReportRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: {
      owner_user_id?: number;
      alias_id?: number;
      report_date?: string;
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
  }): Promise<ReplacementReportRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.owner_user_id !== undefined) results = results.filter((r) => r.owner_user_id === args.where!.owner_user_id);
    if (args?.where?.alias_id !== undefined) results = results.filter((r) => r.alias_id === args.where!.alias_id);
    if (args?.where?.report_date !== undefined) results = results.filter((r) => r.report_date === args.where!.report_date);
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof ReplacementReportRecord] as string | number;
        const bv = b[key as keyof ReplacementReportRecord] as string | number;
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return results;
  }

  async findUnique({ where }: { where: { id?: number; owner_alias_date?: { owner_user_id: number; alias_id: number; report_date: string } } }): Promise<ReplacementReportRecord | null> {
    if (where.id !== undefined) return this.records.get(where.id) ?? null;
    if (where.owner_alias_date) {
      return (
        Array.from(this.records.values()).find(
          (r) => r.owner_user_id === where.owner_alias_date!.owner_user_id
            && r.alias_id === where.owner_alias_date!.alias_id
            && r.report_date === where.owner_alias_date!.report_date,
        ) ?? null
      );
    }
    return null;
  }

  async create({ data }: { data: Omit<ReplacementReportRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<ReplacementReportRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: ReplacementReportRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async update({ where, data }: { where: { id: number }; data: Partial<Omit<ReplacementReportRecord, 'id' | 'created_at' | 'updated_at'>> }): Promise<ReplacementReportRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    const updated: ReplacementReportRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(where.id, updated);
    return updated;
  }

  async delete({ where }: { where: { id: number } }): Promise<ReplacementReportRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(where.id);
    return record;
  }
}

// ─── Replacement Snapshot Model (YP-98B, instantanés de dossiers) ──
export interface ReplacementSnapshotRecord {
  id: number;
  user_id: number;
  alias_id: number | null;
  period_start: string;
  period_end: string;
  class_ids: number[];
  class_names: string[];
  dossier: unknown;
  format_version: number;
  created_at: Date;
  updated_at: Date;
}

class MemoryReplacementSnapshotModel {
  private records: Map<number, ReplacementSnapshotRecord> = new Map();
  private nextId = 1;

  async findMany(args?: {
    where?: {
      user_id?: number;
      period_start?: string;
      period_end?: string;
      alias_id?: number | null;
      created_at?: { gte?: Date };
    };
    orderBy?: { [key: string]: 'asc' | 'desc' };
    select?: unknown;
  }): Promise<Partial<ReplacementSnapshotRecord>[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.user_id !== undefined) results = results.filter((r) => r.user_id === args.where!.user_id);
    if (args?.where?.period_start !== undefined) results = results.filter((r) => r.period_start === args.where!.period_start);
    if (args?.where?.period_end !== undefined) results = results.filter((r) => r.period_end === args.where!.period_end);
    if (args?.where?.alias_id !== undefined) results = results.filter((r) => r.alias_id === args.where!.alias_id);
    if (args?.where?.created_at?.gte !== undefined) results = results.filter((r) => r.created_at >= args.where!.created_at!.gte!);
    if (args?.orderBy) {
      const key = Object.keys(args.orderBy)[0];
      const dir = args.orderBy[key];
      results.sort((a, b) => {
        const av = a[key as keyof ReplacementSnapshotRecord] as string | number | Date;
        const bv = b[key as keyof ReplacementSnapshotRecord] as string | number | Date;
        const avT = av instanceof Date ? av.getTime() : av;
        const bvT = bv instanceof Date ? bv.getTime() : bv;
        if (avT < bvT) return dir === 'asc' ? -1 : 1;
        if (avT > bvT) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    if (args?.select) {
      const keys = Object.keys(args.select as Record<string, unknown>).filter((k) => (args.select as Record<string, unknown>)[k]);
      return results.map((r) => Object.fromEntries(keys.map((k) => [k, (r as unknown as Record<string, unknown>)[k]])));
    }
    return results;
  }

  async findUnique({ where }: { where: { id: number } }): Promise<ReplacementSnapshotRecord | null> {
    return this.records.get(where.id) ?? null;
  }

  async create({ data }: { data: Omit<ReplacementSnapshotRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<ReplacementSnapshotRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: ReplacementSnapshotRecord = { id, ...data, created_at: now, updated_at: now };
    this.records.set(id, record);
    return record;
  }

  async delete({ where }: { where: { id: number } }): Promise<ReplacementSnapshotRecord> {
    const record = this.records.get(where.id);
    if (!record) throw new Error('Record not found');
    this.records.delete(where.id);
    return record;
  }
}

// ─── User Alias Model (YP-37) ────────────────────────────────────────
interface AliasLoginLogRecord {
  id: number;
  alias_id: number;
  success: boolean;
  created_at: Date;
}

// Règles finales des Alias : type (permanent/temporaire), lecture seule, échéance.
interface UserAliasRecord {
  id: number;
  email: string;
  password_hash: string;
  owner_user_id: number;
  is_active: boolean;
  allowed_modules: string[] | null;
  allowed_classes: number[] | null;
  sessions_valid_from: Date | null;
  alias_kind: 'permanent' | 'temporary' | null;
  read_only: boolean | null;
  expires_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface UserAliasWhereUnique {
  id?: number;
  email?: string;
}

class MemoryUserAliasModel {
  private records: Map<number, UserAliasRecord> = new Map();
  private nextId = 1;
  private emailIndex: Map<string, number> = new Map();

  async findUnique({ where }: { where: UserAliasWhereUnique }): Promise<UserAliasRecord | null> {
    if (where.email !== undefined) {
      const id = this.emailIndex.get(where.email.toLowerCase());
      if (id === undefined) return null;
      return this.records.get(id) ?? null;
    }
    if (where.id !== undefined) {
      return this.records.get(where.id) ?? null;
    }
    return null;
  }

  async findMany(args?: { where?: { owner_user_id?: number } }): Promise<UserAliasRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.owner_user_id !== undefined) {
      results = results.filter((r) => r.owner_user_id === args.where!.owner_user_id);
    }
    results.sort((a, b) => a.id - b.id);
    return results;
  }

  async create({ data }: { data: Omit<UserAliasRecord, 'id' | 'created_at' | 'updated_at'> }): Promise<UserAliasRecord> {
    const id = this.nextId++;
    const now = new Date();
    const record: UserAliasRecord = { ...data, id, created_at: now, updated_at: now };
    this.records.set(id, record);
    this.emailIndex.set(data.email.toLowerCase(), id);
    return record;
  }

  async update({ where, data }: { where: UserAliasWhereUnique; data: Partial<Pick<UserAliasRecord, 'email' | 'password_hash' | 'is_active' | 'allowed_modules' | 'allowed_classes' | 'sessions_valid_from' | 'alias_kind' | 'read_only' | 'expires_at'>> }): Promise<UserAliasRecord> {
    let record: UserAliasRecord | null = null;
    if (where.email !== undefined) {
      const id = this.emailIndex.get(where.email.toLowerCase());
      record = id === undefined ? null : this.records.get(id) ?? null;
    } else if (where.id !== undefined) {
      record = this.records.get(where.id) ?? null;
    }
    if (!record) throw new Error('Record not found');
    const updated: UserAliasRecord = { ...record, ...data, updated_at: new Date() };
    this.records.set(record.id, updated);
    if (data.email && data.email.toLowerCase() !== record.email.toLowerCase()) {
      this.emailIndex.delete(record.email.toLowerCase());
      this.emailIndex.set(data.email.toLowerCase(), record.id);
    }
    return updated;
  }

  async delete({ where }: { where: UserAliasWhereUnique }): Promise<UserAliasRecord> {
    const record = where.id !== undefined ? this.records.get(where.id) ?? null : null;
    if (!record) throw new Error('Record not found');
    this.records.delete(record.id);
    this.emailIndex.delete(record.email.toLowerCase());
    return record;
  }
}

// Historique des connexions des Alias (YP-37 Phase 5) : simple liste ordonnée.
class MemoryAliasLoginLogModel {
  private records: Map<number, AliasLoginLogRecord> = new Map();
  private nextId = 1;

  async create({ data }: { data: Omit<AliasLoginLogRecord, 'id'> }): Promise<AliasLoginLogRecord> {
    const id = this.nextId++;
    const record: AliasLoginLogRecord = { id, ...data };
    this.records.set(id, record);
    return record;
  }

  async findMany(args?: { where?: { alias_id?: number }; orderBy?: unknown; take?: number }): Promise<AliasLoginLogRecord[]> {
    let results = Array.from(this.records.values());
    if (args?.where?.alias_id !== undefined) {
      results = results.filter((r) => r.alias_id === args.where!.alias_id);
    }
    results.sort((a, b) => b.created_at.getTime() - a.created_at.getTime() || b.id - a.id);
    if (args?.take !== undefined) results = results.slice(0, args.take);
    return results;
  }
}

interface AliasLoginLogRecord {
  id: number;
  alias_id: number;
  success: boolean;
  created_at: Date;
}

// Proxy wrapper: adds generic findMany() and deleteMany() if the model doesn't have them,
// or wraps existing findMany to handle being called with no args (backup uses findMany() with no filter).
function withGenericCrud<T extends object>(model: T): T {
  return new Proxy(model, {
    get(target, prop, receiver) {
      // findMany: if the model has it, wrap to handle no-arg call; otherwise provide generic
      if (prop === 'findMany') {
        if (typeof (target as any).findMany === 'function') {
          const original = (target as any).findMany.bind(target);
          return async (args?: unknown) => {
            if (args === undefined || args === null) {
              const records = (target as any).records;
              if (records instanceof Map) return Array.from(records.values());
              return [];
            }
            return original(args);
          };
        }
        return async () => {
          const records = (target as any).records;
          if (records instanceof Map) return Array.from(records.values());
          return [];
        };
      }
      // deleteMany: if the model has it, wrap to handle no-arg call; otherwise provide generic
      if (prop === 'deleteMany') {
        if (typeof (target as any).deleteMany === 'function') {
          const original = (target as any).deleteMany.bind(target);
          return async (args?: unknown) => {
            if (args === undefined || args === null) {
              const records = (target as any).records;
              if (records instanceof Map) {
                const count = records.size;
                records.clear();
                return { count };
              }
              return { count: 0 };
            }
            return original(args);
          };
        }
        return async () => {
          const records = (target as any).records;
          if (records instanceof Map) {
            const count = records.size;
            records.clear();
            return { count };
          }
          return { count: 0 };
        };
      }
      // Generic create: insert a record, preserving id when explicitly provided (backup restore).
      // Models with a custom create() assign their own nextId++ and ignore any provided id;
      // to keep foreign-key integrity during restore we bypass them when data.id is set,
      // while still maintaining the User email index.
      if (prop === 'create') {
        const hasCustomCreate = typeof (target as any).create === 'function';
        return async ({ data }: { data: Record<string, unknown> }) => {
          const records = (target as any).records as Map<number, any> | undefined;
          if (!(records instanceof Map)) throw new Error('Cannot create: no records map');

          if (data.id !== undefined && data.id !== null) {
            const id = Number(data.id);
            const now = new Date();
            const record = { ...data, id, created_at: data.created_at ?? now, updated_at: data.updated_at ?? now };
            records.set(id, record);
            const nextId = (target as any).nextId as number | undefined;
            if (nextId === undefined || id >= nextId) (target as any).nextId = id + 1;
            if ((target as any).emailIndex instanceof Map && typeof data.email === 'string') {
              (target as any).emailIndex.set((data.email as string).toLowerCase(), id);
            }
            return record;
          }

          if (hasCustomCreate) {
            return (target as any).create({ data });
          }
          const id = (target as any).nextId ?? (Math.max(0, ...(Array.from(records.keys()) as number[])) + 1);
          (target as any).nextId = id + 1;
          const now = new Date();
          const record = { id, ...data, created_at: now, updated_at: now };
          records.set(id, record);
          return record;
        };
      }
      if (prop in target) {
        return Reflect.get(target, prop, receiver);
      }
      return undefined;
    },
  }) as T;
}

export interface MemoryPrismaClient {
  user: MemoryUserModel;
  class: MemoryClassModel;
  student: MemoryStudentModel;
  classPlan: MemoryClassPlanModel;
  schedule: MemoryScheduleModel;
  classSchedule: MemoryClassScheduleModel;
  journal: MemoryJournalModel;
  schoolYear: MemorySchoolYearModel;
  $connect: () => Promise<void>;
  $disconnect: () => Promise<void>;
  // YP-93H : sémantique transactionnelle minimale pour la route des
  // notifications collaboratives. Les modèles mémoire valident déjà la
  // contrainte unique AVANT d'écrire (pas d'envoi partiel) ; l'exécution
  // séquentielle ici est donc équivalente pour ce cas d'usage.
  $transaction: <T>(operations: T | Promise<T> | (T | Promise<T>)[]) => Promise<T[]>;
  observation: MemoryObservationModel;
  absence: MemoryAbsenceModel;
  homework: MemoryHomeworkModel;
  homeworkOverride: MemoryHomeworkOverrideModel;
  homeworkFicheOptions: MemoryHomeworkFicheOptionsModel;
  homeworkStudentWeek: MemoryHomeworkStudentWeekModel;
  tracking: MemoryTrackingModel;
  scheduleException: MemoryScheduleExceptionModel;
  evaluation: MemoryEvaluationModel;
  grade: MemoryGradeModel;
  compensation: MemoryCompensationModel;
  studentContact: MemoryStudentContactModel;
  studentSupport: MemoryStudentSupportModel;
  dashboardPreference: MemoryDashboardPreferenceModel;
  userPreference: MemoryUserPreferenceModel;
  perObjective: MemoryPerObjectiveModel;
  share: MemoryShareModel;
  shareClass: MemoryShareClassModel;
  shareModule: MemoryShareModuleModel;
  studentArchive: MemoryStudentArchiveModel;
  studentDocument: MemoryStudentDocumentModel;
  reminder: MemoryReminderModel;
  todoTask: MemoryTodoTaskModel;
  carnetNote: MemoryCarnetNoteModel;
  daySummary: MemoryDaySummaryModel;
  classTeamMember: MemoryClassTeamMemberModel;
  interview: MemoryInterviewModel;
  interviewComment: MemoryInterviewCommentModel;
  userAlias: MemoryUserAliasModel;
  aliasLoginLog: MemoryAliasLoginLogModel;
  replacementReport: MemoryReplacementReportModel;
  replacementSnapshot: MemoryReplacementSnapshotModel;
  studentCapabilityReport: MemoryStudentCapabilityReportModel;
  behaviorReport: MemoryBehaviorReportModel;
  collaborationNotification: MemoryCollaborationNotificationModel;
  notification: MemoryNotificationModel;
  notificationRead: MemoryNotificationReadModel;
  appSetting: MemoryAppSettingModel;
}

export function createMemoryClient(): MemoryPrismaClient {
  return {
    user: withGenericCrud(new MemoryUserModel()),
    class: withGenericCrud(new MemoryClassModel()),
    student: withGenericCrud(new MemoryStudentModel()),
    classPlan: withGenericCrud(new MemoryClassPlanModel()),
    schedule: withGenericCrud(new MemoryScheduleModel()),
    classSchedule: withGenericCrud(new MemoryClassScheduleModel()),
    journal: withGenericCrud(new MemoryJournalModel()),
    schoolYear: withGenericCrud(new MemorySchoolYearModel()),
    observation: withGenericCrud(new MemoryObservationModel()),
    absence: withGenericCrud(new MemoryAbsenceModel()),
    homework: withGenericCrud(new MemoryHomeworkModel()),
    homeworkOverride: withGenericCrud(new MemoryHomeworkOverrideModel()),
    homeworkFicheOptions: withGenericCrud(new MemoryHomeworkFicheOptionsModel()),
    homeworkStudentWeek: withGenericCrud(new MemoryHomeworkStudentWeekModel()),
    tracking: withGenericCrud(new MemoryTrackingModel()),
    scheduleException: withGenericCrud(new MemoryScheduleExceptionModel()),
    evaluation: withGenericCrud(new MemoryEvaluationModel()),
    grade: withGenericCrud(new MemoryGradeModel()),
    compensation: withGenericCrud(new MemoryCompensationModel()),
    studentContact: withGenericCrud(new MemoryStudentContactModel()),
    studentSupport: withGenericCrud(new MemoryStudentSupportModel()),
    dashboardPreference: withGenericCrud(new MemoryDashboardPreferenceModel()),
    userPreference: withGenericCrud(new MemoryUserPreferenceModel()),
    perObjective: withGenericCrud(new MemoryPerObjectiveModel()),
    share: withGenericCrud(new MemoryShareModel()),
    shareClass: withGenericCrud(new MemoryShareClassModel()),
    shareModule: withGenericCrud(new MemoryShareModuleModel()),
    studentArchive: withGenericCrud(new MemoryStudentArchiveModel()),
    studentDocument: withGenericCrud(new MemoryStudentDocumentModel()),
    reminder: withGenericCrud(new MemoryReminderModel()),
    todoTask: withGenericCrud(new MemoryTodoTaskModel()),
    carnetNote: withGenericCrud(new MemoryCarnetNoteModel()),
    daySummary: withGenericCrud(new MemoryDaySummaryModel()),
    classTeamMember: withGenericCrud(new MemoryClassTeamMemberModel()),
    interview: withGenericCrud(new MemoryInterviewModel()),
    interviewComment: withGenericCrud(new MemoryInterviewCommentModel()),
    userAlias: withGenericCrud(new MemoryUserAliasModel()),
    aliasLoginLog: withGenericCrud(new MemoryAliasLoginLogModel()),
    replacementReport: withGenericCrud(new MemoryReplacementReportModel()),
    replacementSnapshot: withGenericCrud(new MemoryReplacementSnapshotModel()),
    studentCapabilityReport: withGenericCrud(new MemoryStudentCapabilityReportModel()),
    behaviorReport: withGenericCrud(new MemoryBehaviorReportModel()),
    collaborationNotification: new MemoryCollaborationNotificationModel(),
    notification: new MemoryNotificationModel(),
    notificationRead: new MemoryNotificationReadModel(),
    appSetting: new MemoryAppSettingModel(),
    $connect: async () => {},
    $disconnect: async () => {},
    $transaction: async <T,>(ops: T | Promise<T> | (T | Promise<T>)[]): Promise<T[]> => {
      const list = Array.isArray(ops) ? ops : [ops];
      return Promise.all(list.map((op) => Promise.resolve(op)));
    },
  };
}
