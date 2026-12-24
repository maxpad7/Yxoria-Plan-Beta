const API_URL = import.meta.env.VITE_API_URL || 'https://yxoriaplan.maxpad.ch/api';

export const ADMIN_EMAIL = 'maxpad7.officiel@gmail.com';

export interface AuthUser {
  id: number;
  firstname: string;
  lastname: string;
  email: string;
  role: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
  alias?: { id: number; email: string; allowed_modules: string[] | null; allowed_classes: number[] | null; session_token?: string } | null;
}

export interface ApiResponse {
  message?: string;
  error?: string;
  resetToken?: string;
}

export interface ClassItem {
  id: number;
  user_id: number;
  school_year_id: number | null;
  name: string;
  level: string;
  cycle?: string | null;
  school_year: string;
  description: string;
  archived: boolean;
  is_primary?: boolean;
  grading_system?: string;
  team?: ClassTeamMemberData[];
  created_at: string;
  updated_at: string;
}

export interface ClassTeamMemberData {
  role: string;
  name: string;
  email?: string;
  /** YP-95 : téléphone indicatif (facultatif, libre). */
  phone?: string;
  /** YP-95 : jours de travail lun→ven, sélection multiple, stocké « lun,mar » (facultatif). */
  work_days?: string;
}

export const CLASS_TEAM_ROLES = [
  'Titulaire',
  'Titulaire 2',
  'Titulaire 3',
  'Enseignant spécialisé',
  'Logopédiste',
  'Psychologue',
  'Psychomotricien',
  'AVS',
  'Intervenant',
  'Enseignant FLS',
  'Autre',
] as const;

// YP-95 : jours de travail de la fiche professionnel (lundi → vendredi uniquement).
export const WORK_DAY_OPTIONS = [
  { value: 'lun', label: 'Lundi' },
  { value: 'mar', label: 'Mardi' },
  { value: 'mer', label: 'Mercredi' },
  { value: 'jeu', label: 'Jeudi' },
  { value: 'ven', label: 'Vendredi' },
] as const;

// YP-34 Phase 4 : options « Afficher uniquement » (rôles + personnes des équipes de classe)
export function teamFilterOptions(
  classes: { team?: { role: string; name: string }[] }[],
): { value: string; isRole: boolean }[] {
  const options: { value: string; isRole: boolean }[] = CLASS_TEAM_ROLES.map((role) => ({ value: role, isRole: true }));
  const seen = new Set<string>();
  for (const cls of classes) {
    for (const m of cls.team ?? []) {
      const name = m.name.trim();
      if (!name) continue;
      const label = `${m.role} — ${name}`;
      if (!seen.has(label)) {
        seen.add(label);
        options.push({ value: label, isRole: false });
      }
    }
  }
  return options;
}

// Correspondance filtre ↔ champs Rédigé par / Présents (libellés enregistrés, insensible à la casse)
export function matchesTeamFilter(
  filterValue: string,
  writtenBy: string | undefined,
  presentPeople: string | undefined,
): boolean {
  const f = filterValue.toLowerCase();
  if (writtenBy && writtenBy.toLowerCase() === f) return true;
  if (presentPeople) {
    for (const p of presentPeople.split('\n')) {
      const label = p.trim().toLowerCase();
      if (label === f) return true;
      if (!filterValue.includes('—') && label.startsWith(`${f} —`)) return true;
    }
  }
  return false;
}

export interface SharedClass extends ClassItem {
  shared: true;
  owner_user_id: number;
  owner_name: string;
  owner_email: string;
  share_permission: 'read' | 'write';
  share_id: number;
}


export interface StudentItem {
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
  created_at: string;
  updated_at: string;
}

export interface StudentContactItem {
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
  created_at: string;
  updated_at: string;
}

export interface StudentContactBody {
  school_year_id?: number | null;
  student_id: number;
  gender?: string;
  lastname?: string;
  firstname?: string;
  relationship?: string;
  birthdate?: string;
  parental_authority?: boolean;
  avs_number?: string;
  nationality?: string;
  residence_country?: string;
  commune?: string;
  npa?: string;
  street?: string;
  street_number?: string;
  address_complement?: string;
  phone_private?: string;
  phone_work?: string;
  email_private?: string;
  email_work?: string;
}

export interface StudentSupportItem {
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
  created_at: string;
  updated_at: string;
}

export interface StudentSupportBody {
  school_year_id?: number | null;
  student_id: number;
  support_type: string;
  enabled?: boolean;
  start_date?: string;
  status?: string;
  reference_person?: string;
  remarks?: string;
  extra_time?: boolean;
  extra_time_minutes?: number;
  computer?: boolean;
  instructions_reread?: boolean;
  instructions_reformulated?: boolean;
  extra_material?: boolean;
  extra_material_desc?: string;
  differentiated_format?: boolean;
  differentiated_format_desc?: string;
  adult_dictation?: boolean;
  other?: boolean;
  other_desc?: string;
}

export const SUPPORT_TYPES = [
  { key: 'mta', label: 'Moyens techniques auxiliaires (MTA)' },
  { key: 'psychology', label: 'Psychologie' },
  { key: 'psychomotricity', label: 'Psychomotricité' },
  { key: 'logopedics', label: 'Logopédie' },
  { key: 'mar', label: 'Mesures d\'aides renforcées (MAR)' },
  { key: 'mao', label: 'Mesures d\'aides ordinaires (MAO)' },
  { key: 'ma', label: 'Mesures d\'aides (MA)' },
  { key: 'compensation', label: 'Compensation des désavantages' },
  { key: 'appuis', label: 'Appuis' },
  { key: 'mip', label: 'Mesures internes ponctuelles (MIP)' },
  { key: 'other', label: 'Autres' },
] as const;

export const COMPENSATION_MEASURES_LIST = [
  { key: 'extra_time', label: 'Temps supplémentaire' },
  { key: 'computer', label: 'Ordinateur' },
  { key: 'instructions_reread', label: 'Relecture des consignes' },
  { key: 'instructions_reformulated', label: 'Reformulation des consignes' },
  { key: 'extra_material', label: 'Matériel supplémentaire' },
  { key: 'differentiated_format', label: 'Format différencié' },
  { key: 'adult_dictation', label: 'Dictée à l\'adulte' },
  { key: 'other', label: 'Autres' },
] as const;

// Libellés français des statuts de suivi (MTA) — source unique partagée
// (page Élèves, synthèse, PDF) pour qu'aucune valeur technique n'apparaisse.
export const MTA_STATUS_OPTIONS = [
  { value: '', label: '—' },
  { value: 'testing', label: 'En test' },
  { value: 'validated', label: 'Validé' },
] as const;

export function supportStatusLabel(status?: string | null): string {
  if (!status) return '';
  return MTA_STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status;
}

export interface PlanItemData {
  id: string;
  type: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  color: string;
  locked: boolean;
  zIndex: number;
  studentId?: number;
}

export type PlanMode = 'classroom' | 'sport';

export interface ClassPlanItem {
  id: number;
  class_id: number;
  name: string;
  plan_type: PlanMode;
  items: PlanItemData[];
  created_at: string;
  updated_at: string;
}

const tokenStorage = {
  get: () => localStorage.getItem('yxoria_token'),
};

// YP-37 Phase 3 : identifiant de l'Alias courant, envoyé sur chaque requête
// pour que le serveur applique le filtrage par classes autorisées.
export function getAliasId(): number | null {
  const raw = localStorage.getItem('yxoria_alias');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { id?: number } | null;
    return typeof parsed?.id === 'number' ? parsed.id : null;
  } catch {
    return null;
  }
}

// YP-37 Phase 6 : jeton de session de l'Alias (horodatage d'émission), présenté à
// chaque requête. Après un renouvellement de mot de passe, les anciennes sessions
// ne correspondent plus et sont refusées par le serveur (déconnexion forcée).
function getAliasSessionToken(): string | null {
  const raw = localStorage.getItem('yxoria_alias');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { session_token?: string } | null;
    return typeof parsed?.session_token === 'string' ? parsed.session_token : null;
  } catch {
    return null;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = tokenStorage.get();
  const aliasId = getAliasId();
  const aliasSessionToken = getAliasSessionToken();
  const res = await fetch(`${API_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(aliasId !== null ? { 'X-Alias-Id': String(aliasId) } : {}),
      ...(aliasId !== null && aliasSessionToken ? { 'X-Alias-Since': aliasSessionToken } : {}),
      ...options.headers,
    },
    ...options,
  });

  const data = await res.json();

  if (!res.ok) {
    // YP-37 Phase 4 : session Alias invalidée (suspendu/supprimé/expiré) → déconnexion
    // immédiate. YP-96 : seules ces invalidations provoquent la déconnexion — un
    // refus de lecture seule (« Alias en lecture seule ») ou une autre erreur 403
    // mentionnant l'Alias remonte comme erreur normale, sans purger la session
    // (les authentifications restent gérées par le bloc 401 du serveur).
    if (res.status === 403 && typeof data.error === 'string' && /alias.*(invalide|désactivé|désactive)/i.test(data.error)) {
      localStorage.removeItem('yxoria_token');
      localStorage.removeItem('yxoria_user');
      localStorage.removeItem('yxoria_alias');
      window.location.href = '/login';
      throw new Error(data.error);
    }
    throw new Error(data.error || 'Une erreur est survenue');
  }

  return data as T;
}

export function isAdmin(user: AuthUser | null): boolean {
  if (!user) return false;
  return user.role === 'admin' || user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export const authApi = {
  register: (body: { firstname: string; lastname: string; email: string; password: string }) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),

  login: (body: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),

  logout: () =>
    request<ApiResponse>('/auth/logout', { method: 'POST' }),

  forgotPassword: (body: { email: string }) =>
    request<ApiResponse>('/auth/forgot-password', { method: 'POST', body: JSON.stringify(body) }),

  resetPassword: (body: { token: string; password: string }) =>
    request<ApiResponse>('/auth/reset-password', { method: 'POST', body: JSON.stringify(body) }),
};

// YP-37 Phase 1 : comptes Alias (identifiants secondaires du compte principal).
// Règles finales : alias_kind ('permanent' | 'temporary', null = Alias antérieur),
// read_only (lecture seule), expires_at (date de fin d'un temporaire).
export interface UserAliasItem {
  id: number;
  email: string;
  owner_user_id: number;
  is_active: boolean;
  alias_kind?: 'permanent' | 'temporary' | null;
  read_only?: boolean | null;
  expires_at?: string | null;
}

// YP-98 : informations école du dossier remplaçant (persistantes).
export interface SchoolContactEntry {
  id: number;
  firstname: string;
  lastname: string;
  role: string;
  phone: string;
  email: string;
  student_ids: number[];
}

export interface SchoolDutyEntry {
  id: number;
  day: string;
  start_time: string;
  end_time: string;
  location: string;
  notes: string;
}

export interface SchoolInfoPayload {
  school_name?: string;
  address?: string;
  postal_code?: string;
  city?: string;
  building?: string;
  floor?: string;
  room?: string;
  parking_available?: boolean;
  parking_location?: string;
  parking_access?: string;
  parking_image?: string;
  printer_mac?: string;
  printer_pc?: string;
  keys_pickup?: string;
  keys_return?: string;
  keys_notes?: string;
  emergency_contacts?: unknown;
  lunch_school?: string;
  lunch_around?: string;
  it_equipment?: string;
  other_info?: string;
}

export const schoolInfoApi = {
  get: () =>
    request<{ info: (SchoolInfoPayload & { id: number }) | null; contacts: SchoolContactEntry[]; duties: SchoolDutyEntry[] }>('/school-info'),

  updateInfo: (body: SchoolInfoPayload) =>
    request<Record<string, unknown>>('/school-info/info', { method: 'PUT', body: JSON.stringify(body) }),

  createContact: (body: Partial<SchoolContactEntry>) =>
    request<SchoolContactEntry>('/school-info/contacts', { method: 'POST', body: JSON.stringify(body) }),

  updateContact: (id: number, body: Partial<SchoolContactEntry>) =>
    request<SchoolContactEntry>(`/school-info/contacts/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  deleteContact: (id: number) =>
    request<ApiResponse>(`/school-info/contacts/${id}`, { method: 'DELETE' }),

  createDuty: (body: Partial<SchoolDutyEntry>) =>
    request<SchoolDutyEntry>('/school-info/duties', { method: 'POST', body: JSON.stringify(body) }),

  updateDuty: (id: number, body: Partial<SchoolDutyEntry>) =>
    request<SchoolDutyEntry>(`/school-info/duties/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  deleteDuty: (id: number) =>
    request<ApiResponse>(`/school-info/duties/${id}`, { method: 'DELETE' }),
};

// YP-98B : instantanés historiques des dossiers de remplacement (résumés).
export interface ReplacementSnapshotSummary {
  id: number;
  period_start: string;
  period_end: string;
  class_ids: number[];
  class_names: string[];
  alias_id: number | null;
  format_version: number;
  created_at: string;
}

export const replacementSnapshotsApi = {
  list: () =>
    request<ReplacementSnapshotSummary[]>('/replacement-snapshots'),

  get: (id: number) =>
    request<ReplacementSnapshotSummary & { dossier: unknown; user_id: number }>(`/replacement-snapshots/${id}`),

  create: (body: { period_start: string; period_end: string; class_ids: number[]; class_names: string[]; alias_id?: number | null; dossier: unknown }) =>
    request<Record<string, unknown>>('/replacement-snapshots', { method: 'POST', body: JSON.stringify(body) }),
};

export const userAliasesApi = {
  list: () =>
    request<(UserAliasItem & { allowed_modules?: string[] | null; allowed_classes?: number[] | null })[]>('/user-aliases'),

  create: (body: { email: string; password: string; allowed_modules?: string[] | null; allowed_classes?: number[] | null; alias_kind?: 'permanent' | 'temporary'; read_only?: boolean; expires_at?: string }) =>
    request<UserAliasItem & { allowed_modules?: string[] | null; allowed_classes?: number[] | null }>('/user-aliases', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: { is_active?: boolean; password?: string; allowed_modules?: string[] | null; allowed_classes?: number[] | null; read_only?: boolean; expires_at?: string }) =>
    request<UserAliasItem & { allowed_modules?: string[] | null; allowed_classes?: number[] | null }>(`/user-aliases/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/user-aliases/${id}`, { method: 'DELETE' }),

  loginHistory: () =>
    request<{ id: number; alias_id: number; alias_email: string; success: boolean; created_at: string }[]>('/user-aliases/login-logs/history'),
};

// YP — Assistant de remplacement, Phase 8 : compte-rendu rédigé par l'Alias
// remplaçant, adressé au titulaire.
export interface ReplacementReportItem {
  id: number;
  owner_user_id: number;
  alias_id: number;
  alias_email: string;
  report_date: string;
  summary: string;
  important_info: string;
  created_at: string;
  updated_at: string;
}

export const replacementReportsApi = {
  list: () =>
    request<ReplacementReportItem[]>('/replacement-reports'),

  create: (body: { report_date: string; summary?: string; important_info?: string }) =>
    request<ReplacementReportItem>('/replacement-reports', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: { summary?: string; important_info?: string }) =>
    request<ReplacementReportItem>(`/replacement-reports/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/replacement-reports/${id}`, { method: 'DELETE' }),
};

// YP-37 Phase 6 : état de sécurité renvoyé avec chaque Alias.
export interface AliasSecurityInfo {
  recent_failures: number;
  locked_until: string | null;
  status: 'active' | 'suspended' | 'locked';
  last_login_at: string | null;
}

export interface SchoolYearItem {
  id: number;
  user_id: number;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export const schoolYearsApi = {
  list: () =>
    request<SchoolYearItem[]>('/school-years'),

  create: (body: { name: string; start_date: string; end_date: string; is_active?: boolean; is_primary?: boolean }) =>
    request<SchoolYearItem>('/school-years', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<{ name: string; start_date: string; end_date: string; is_active: boolean; is_primary: boolean }>) =>
    request<SchoolYearItem>(`/school-years/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/school-years/${id}`, { method: 'DELETE' }),
};

export const classesApi = {
  list: (schoolYearId?: number) =>
    request<(ClassItem | SharedClass)[]>(schoolYearId ? `/classes?school_year_id=${schoolYearId}` : '/classes'),

  create: (body: { name: string; level: string; school_year: string; school_year_id?: number | null; description?: string; grading_system?: string; team?: ClassTeamMemberData[] }) =>
    request<ClassItem>('/classes', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<{ name: string; level: string; school_year: string; school_year_id: number | null; description: string; archived: boolean; is_primary: boolean; grading_system: string; team: ClassTeamMemberData[] }>) =>
    request<ClassItem>(`/classes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/classes/${id}`, { method: 'DELETE' }),
};

export const studentsApi = {
  list: (classId?: number) =>
    request<StudentItem[]>(classId ? `/students?class_id=${classId}` : '/students'),

  create: (body: Partial<StudentItem> & { class_id: number; lastname: string; firstname: string }) =>
    request<StudentItem>('/students', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<StudentItem>) =>
    request<StudentItem>(`/students/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/students/${id}`, { method: 'DELETE' }),
};

export const studentContactsApi = {
  list: (params?: { student_id?: number; school_year_id?: number }) => {
    const qs = new URLSearchParams();
    if (params?.student_id) qs.set('student_id', String(params.student_id));
    if (params?.school_year_id) qs.set('school_year_id', String(params.school_year_id));
    const query = qs.toString();
    return request<StudentContactItem[]>(`/student-contacts${query ? `?${query}` : ''}`);
  },

  create: (body: StudentContactBody) =>
    request<StudentContactItem>('/student-contacts', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<StudentContactBody>) =>
    request<StudentContactItem>(`/student-contacts/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/student-contacts/${id}`, { method: 'DELETE' }),
};

export const studentSupportsApi = {
  list: (params?: { student_id?: number; school_year_id?: number }) => {
    const qs = new URLSearchParams();
    if (params?.student_id) qs.set('student_id', String(params.student_id));
    if (params?.school_year_id) qs.set('school_year_id', String(params.school_year_id));
    const query = qs.toString();
    return request<StudentSupportItem[]>(`/student-supports${query ? `?${query}` : ''}`);
  },

  save: (body: StudentSupportBody) =>
    request<StudentSupportItem>('/student-supports', { method: 'POST', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/student-supports/${id}`, { method: 'DELETE' }),
};

// YP-68 : bilans des capacités transversales du dossier élève
export interface StudentCapabilityReportItem {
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
  created_at: string;
  updated_at: string;
}

export interface StudentCapabilityReportBody {
  school_year_id?: number | null;
  student_id: number;
  semester?: number;
  report_date: string;
  title?: string;
  author?: string;
  communication?: string;
  collaboration?: string;
  critical_thinking?: string;
  creative_thinking?: string;
  reflective_approach?: string;
  learning_strategies?: string;
}

export const studentCapabilitiesApi = {
  list: (params?: { student_id?: number; school_year_id?: number }) => {
    const qs = new URLSearchParams();
    if (params?.student_id) qs.set('student_id', String(params.student_id));
    if (params?.school_year_id) qs.set('school_year_id', String(params.school_year_id));
    const query = qs.toString();
    return request<StudentCapabilityReportItem[]>(`/student-capabilities${query ? `?${query}` : ''}`);
  },

  create: (body: StudentCapabilityReportBody) =>
    request<StudentCapabilityReportItem>('/student-capabilities', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<StudentCapabilityReportBody>) =>
    request<StudentCapabilityReportItem>(`/student-capabilities/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/student-capabilities/${id}`, { method: 'DELETE' }),
};

// ============================================================
// BEHAVIOR REPORTS (YP-92B) — bilans comportementaux par élève
// ============================================================

// Types de bilan : Positif | À surveiller | Incident | Information
export const BEHAVIOR_TYPES = ['positive', 'watch', 'incident', 'information'] as const;
export type BehaviorType = (typeof BEHAVIOR_TYPES)[number];

export const BEHAVIOR_TYPE_LABELS: Record<BehaviorType, string> = {
  positive: 'Positif',
  watch: 'À surveiller',
  incident: 'Incident',
  information: 'Information',
};

// Badge coloré par type (vert / ambre / rouge / bleu)
export const BEHAVIOR_TYPE_STYLES: Record<BehaviorType, string> = {
  positive: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  watch: 'bg-amber-50 text-amber-700 border-amber-200',
  incident: 'bg-rose-50 text-rose-700 border-rose-200',
  information: 'bg-blue-50 text-blue-700 border-blue-200',
};

export interface BehaviorReportItem {
  id: number;
  user_id: number;
  school_year_id: number | null;
  student_id: number;
  class_id: number | null;
  report_date: string;
  type: BehaviorType;
  content: string;
  author: string;
  important_for_replacement: boolean | null;
  created_at: string;
  updated_at: string;
}

export interface BehaviorReportBody {
  school_year_id?: number | null;
  student_id: number;
  report_date: string;
  type: BehaviorType;
  content: string;
  author?: string;
  important_for_replacement?: boolean;
}

export const behaviorReportsApi = {
  list: (params?: { student_id?: number }) => {
    const qs = new URLSearchParams();
    if (params?.student_id) qs.set('student_id', String(params.student_id));
    const query = qs.toString();
    return request<BehaviorReportItem[]>(`/behavior-reports${query ? `?${query}` : ''}`);
  },

  create: (body: BehaviorReportBody) =>
    request<BehaviorReportItem>('/behavior-reports', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<BehaviorReportBody>) =>
    request<BehaviorReportItem>(`/behavior-reports/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/behavior-reports/${id}`, { method: 'DELETE' }),
};

export const plansApi = {
  list: (classId?: number) =>
    request<ClassPlanItem[]>(classId ? `/plans?class_id=${classId}` : '/plans'),

  create: (body: { class_id: number; name: string; plan_type: PlanMode; items?: PlanItemData[] }) =>
    request<ClassPlanItem>('/plans', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<{ name: string; items: PlanItemData[] }>) =>
    request<ClassPlanItem>(`/plans/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  duplicate: (id: number, name: string) =>
    request<ClassPlanItem>(`/plans/${id}/duplicate`, { method: 'POST', body: JSON.stringify({ name }) }),

  delete: (id: number) =>
    request<ApiResponse>(`/plans/${id}`, { method: 'DELETE' }),
};

export interface ScheduleSlot {
  id: string;
  day: string;
  start_time: string;
  end_time: string;
  period: string;
  slot_class_id: number | null;
  disciplines: string[];
  custom_discipline: string;
  room: string;
  intervenants: string;
  teacher_id: number | null;
  bg_color: string;
  border_color: string;
}

export interface ClassScheduleSlot {
  id: string;
  day: string;
  start_time: string;
  end_time: string;
  discipline: string;
  custom_discipline: string;
  teacher_id: number | null;
  room: string;
  bg_color: string;
  border_color: string;
  recurring_specifics?: string;
  include_in_journal?: boolean;
}

export interface ClassScheduleItem {
  id: number;
  class_id: number;
  slots: ClassScheduleSlot[];
  created_at: string;
  updated_at: string;
}

export interface ScheduleItem {
  id: number;
  user_id: number;
  class_id: number | null;
  name: string;
  slots: ScheduleSlot[];
  created_at: string;
  updated_at: string;
}

export const schedulesApi = {
  list: () =>
    request<ScheduleItem[]>('/schedules'),

  create: (body: { name: string; slots?: ScheduleSlot[] }) =>
    request<ScheduleItem>('/schedules', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<{ name: string; slots: ScheduleSlot[] }>) =>
    request<ScheduleItem>(`/schedules/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/schedules/${id}`, { method: 'DELETE' }),

  listClassSchedules: (schoolYearId?: number) =>
    request<ClassScheduleItem[]>(`/schedules/class${schoolYearId ? `?school_year_id=${schoolYearId}` : ''}`),

  getClassSchedule: (classId: number) =>
    request<ClassScheduleItem | null>(`/schedules/class/${classId}`),

  updateClassSchedule: (classId: number, slots: ClassScheduleSlot[]) =>
    request<ClassScheduleItem>(`/schedules/class/${classId}`, { method: 'PUT', body: JSON.stringify({ slots }) }),
};

export interface ScheduleExceptionItem {
  id: number;
  user_id: number;
  school_year_id: number | null;
  scope: 'personal' | 'class';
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
  created_at: string;
  updated_at: string;
}

export interface ScheduleExceptionBody {
  school_year_id?: number | null;
  scope?: 'personal' | 'class';
  title?: string;
  type: string;
  custom_type?: string;
  start_date: string;
  end_date: string;
  all_day?: boolean;
  start_time?: string;
  end_time?: string;
  class_id?: number | null;
  location?: string;
  description?: string;
  affects_slots?: boolean;
  color?: string;
}

export const scheduleExceptionsApi = {
  list: (params?: { school_year_id?: number; class_id?: number }) => {
    const qs = new URLSearchParams();
    if (params?.school_year_id) qs.set('school_year_id', String(params.school_year_id));
    if (params?.class_id) qs.set('class_id', String(params.class_id));
    const query = qs.toString();
    return request<ScheduleExceptionItem[]>(`/schedule-exceptions${query ? `?${query}` : ''}`);
  },

  create: (body: ScheduleExceptionBody) =>
    request<ScheduleExceptionItem>('/schedule-exceptions', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<ScheduleExceptionBody>) =>
    request<ScheduleExceptionItem>(`/schedule-exceptions/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/schedule-exceptions/${id}`, { method: 'DELETE' }),
};

export interface JournalEntry {
  id: number;
  user_id: number;
  schedule_id: number | null;
  class_schedule_id: number | null;
  slot_id: string;
  lesson_date: string;
  status: 'draft' | 'completed';
  content: unknown;
  class_id?: number | null;
  owner_user_id?: number | null;
  created_at: string;
  updated_at: string;
}

export const journalApi = {
  listByClassSchedule: (classScheduleId: number) =>
    request<JournalEntry[]>(`/journal?class_schedule_id=${classScheduleId}`),

  listAll: (schoolYearId?: number) =>
    request<JournalEntry[]>(`/journal${schoolYearId ? `?school_year_id=${schoolYearId}` : ''}`),

  upsert: (body: { class_schedule_id: number; slot_id: string; lesson_date: string; status: string; content: unknown }) =>
    request<JournalEntry>('/journal', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<{ status: string; content: unknown }>) =>
    request<JournalEntry>(`/journal/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/journal/${id}`, { method: 'DELETE' }),
};

export interface ObservationItem {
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
  per_objectives: string[];
  operational_objectives: string;
  transversal_capability: string;
  custom_capability: string;
  validation: string;
  observation_text: string;
  written_by: string;
  present_people: string;
  important_for_replacement: boolean | null;
  created_at: string;
  updated_at: string;
}

export interface ObservationCreateBody {
  school_year_id?: number | null;
  class_id?: number | null;
  student_id: number;
  discipline?: string;
  custom_discipline?: string;
  observation_date: string;
  start_time?: string;
  end_time?: string;
  per_objectives?: string[];
  operational_objectives?: string;
  transversal_capability?: string;
  custom_capability?: string;
  validation?: string;
  observation_text?: string;
  written_by?: string;
  present_people?: string;
  important_for_replacement?: boolean;
}

export type ObservationUpdateBody = Partial<ObservationCreateBody>;

export const observationsApi = {
  list: (params?: { school_year_id?: number; class_id?: number; student_id?: number; discipline?: string; validation?: string }) => {
    const qs = new URLSearchParams();
    if (params?.school_year_id) qs.set('school_year_id', String(params.school_year_id));
    if (params?.class_id) qs.set('class_id', String(params.class_id));
    if (params?.student_id) qs.set('student_id', String(params.student_id));
    if (params?.discipline) qs.set('discipline', params.discipline);
    if (params?.validation) qs.set('validation', params.validation);
    const query = qs.toString();
    return request<ObservationItem[]>(`/observations${query ? `?${query}` : ''}`);
  },

  create: (body: ObservationCreateBody) =>
    request<ObservationItem>('/observations', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: ObservationUpdateBody) =>
    request<ObservationItem>(`/observations/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/observations/${id}`, { method: 'DELETE' }),
};

export interface AbsenceItem {
  id: number;
  user_id: number;
  school_year_id: number | null;
  class_id: number | null;
  student_id: number;
  absence_date: string;
  day_period?: string;
  start_time: string;
  end_time: string;
  reason: string;
  custom_reason: string;
  remarks: string;
  created_at: string;
  updated_at: string;
}

// YP-66 : règle officielle de comptabilisation en demi-journées
// (Matin = 1, Après-midi = 1, Journée complète = 2). Source unique de vérité.
export type AbsenceDayPeriod = 'full' | 'am' | 'pm';

export const ABSENCE_DAY_PERIODS: { value: AbsenceDayPeriod; label: string; shortLabel: string; weight: number }[] = [
  { value: 'full', label: 'Journée complète', shortLabel: 'Journée', weight: 2 },
  { value: 'am', label: 'Matin', shortLabel: 'Matin', weight: 1 },
  { value: 'pm', label: 'Après-midi', shortLabel: 'Après-midi', weight: 1 },
];

export function absenceDayPeriodLabel(period?: string): string {
  if (!period || period === 'full') return 'Journée complète';
  return ABSENCE_DAY_PERIODS.find((p) => p.value === period)?.label ?? 'Journée complète';
}

export function absenceDayPeriodWeight(period?: string): number {
  if (!period || period === 'full') return 2;
  return ABSENCE_DAY_PERIODS.find((p) => p.value === period)?.weight ?? 2;
}

// Total d'absences exprimé en demi-journées (YP-66).
export function computeAbsenceHalfDays(absences: { day_period?: string }[]): number {
  return absences.reduce((acc, a) => acc + absenceDayPeriodWeight(a.day_period), 0);
}

// Affichage systématique avec l'unité « demi-journée(s) » (YP-66).
export function formatAbsenceHalfDays(total: number): string {
  const rounded = Math.round(total * 2) / 2;
  const value = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
  return `${value} demi-journée${rounded > 1 ? 's' : ''}`;
}

export interface AbsenceCreateBody {
  school_year_id?: number | null;
  class_id?: number | null;
  student_id: number;
  absence_date: string;
  day_period?: AbsenceDayPeriod;
  start_time?: string;
  end_time?: string;
  reason?: string;
  custom_reason?: string;
  remarks?: string;
}

export type AbsenceUpdateBody = Partial<AbsenceCreateBody>;

export const absencesApi = {
  list: (params?: { school_year_id?: number; class_id?: number; student_id?: number; reason?: string; absence_date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.school_year_id) qs.set('school_year_id', String(params.school_year_id));
    if (params?.class_id) qs.set('class_id', String(params.class_id));
    if (params?.student_id) qs.set('student_id', String(params.student_id));
    if (params?.reason) qs.set('reason', params.reason);
    if (params?.absence_date) qs.set('absence_date', params.absence_date);
    const query = qs.toString();
    return request<AbsenceItem[]>(`/absences${query ? `?${query}` : ''}`);
  },

  create: (body: AbsenceCreateBody) =>
    request<AbsenceItem>('/absences', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: AbsenceUpdateBody) =>
    request<AbsenceItem>(`/absences/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/absences/${id}`, { method: 'DELETE' }),
};

export type HomeworkType = 'written' | 'oral' | 'digital' | 'event' | 'admin' | 'sport';

export interface HomeworkDifferentiation {
  student_id: number;
  student_name: string;
  content: string;
  remarks: string;
}

export interface HomeworkTrackingEntry {
  student_id: number;
  status: 'done' | 'not_done';
}

export interface HomeworkItem {
  id: number;
  user_id: number;
  school_year_id: number | null;
  class_id: number | null;
  week_start: string;
  day_of_week: string;
  discipline: string;
  custom_discipline: string;
  content: string;
  homework_type: HomeworkType;
  bg_color: string;
  border_color: string;
  teacher_notes: string;
  differentiations: HomeworkDifferentiation[];
  tracking: HomeworkTrackingEntry[];
  carried_over: boolean;
  created_at: string;
  updated_at: string;
}

export interface HomeworkCreateBody {
  school_year_id?: number | null;
  class_id?: number | null;
  week_start: string;
  day_of_week: string;
  discipline?: string;
  custom_discipline?: string;
  content?: string;
  homework_type?: HomeworkType;
  bg_color?: string;
  border_color?: string;
  teacher_notes?: string;
  differentiations?: HomeworkDifferentiation[];
  tracking?: HomeworkTrackingEntry[];
  carried_over?: boolean;
}

export type HomeworkUpdateBody = Partial<HomeworkCreateBody>;

export const homeworkApi = {
  list: (params?: { school_year_id?: number; class_id?: number; week_start?: string }) => {
    const qs = new URLSearchParams();
    if (params?.school_year_id) qs.set('school_year_id', String(params.school_year_id));
    if (params?.class_id) qs.set('class_id', String(params.class_id));
    if (params?.week_start) qs.set('week_start', params.week_start);
    const query = qs.toString();
    return request<HomeworkItem[]>(`/homework${query ? `?${query}` : ''}`);
  },

  create: (body: HomeworkCreateBody) =>
    request<HomeworkItem>('/homework', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: HomeworkUpdateBody) =>
    request<HomeworkItem>(`/homework/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/homework/${id}`, { method: 'DELETE' }),

  missing: (classId: number, schoolYearId: number, studentId: number, excludeWeek?: string) =>
    request<MissingHomework[]>(`/homework/missing/list?class_id=${classId}&school_year_id=${schoolYearId}&student_id=${studentId}${excludeWeek ? `&exclude_week=${excludeWeek}` : ''}`),
};

export interface MissingHomework {
  id: number;
  discipline: string;
  custom_discipline: string;
  content: string;
  week_start: string;
  day_of_week: string;
  homework_type: string;
}

export interface HomeworkOverrideItem {
  id: number;
  user_id: number;
  homework_id: number;
  student_id: number;
  content: string;
  remarks: string;
  is_hidden: boolean;
  created_at: string;
  updated_at: string;
}

export interface HomeworkOverrideBody {
  homework_id: number;
  student_id: number;
  content?: string;
  remarks?: string;
  is_hidden?: boolean;
}

export const homeworkOverrideApi = {
  list: (params: { homework_id?: number; student_id?: number; homework_ids?: number[] }) => {
    const qs = new URLSearchParams();
    if (params.homework_id) qs.set('homework_id', String(params.homework_id));
    if (params.student_id) qs.set('student_id', String(params.student_id));
    if (params.homework_ids?.length) qs.set('homework_ids', params.homework_ids.join(','));
    return request<HomeworkOverrideItem[]>(`/homework-overrides?${qs.toString()}`);
  },

  upsert: (body: HomeworkOverrideBody) =>
    request<HomeworkOverrideItem>('/homework-overrides', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<HomeworkOverrideBody>) =>
    request<HomeworkOverrideItem>(`/homework-overrides/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/homework-overrides/${id}`, { method: 'DELETE' }),
};

export interface HomeworkFicheOptionsItem {
  id: number;
  user_id: number;
  class_id: number;
  week_start: string;
  parent_remarks: boolean;
  student_remarks: boolean;
  teacher_signature: boolean;
  student_signature: boolean;
  parent_signature: boolean;
  created_at: string;
  updated_at: string;
}

export interface HomeworkFicheOptionsBody {
  class_id: number;
  week_start: string;
  parent_remarks?: boolean;
  student_remarks?: boolean;
  teacher_signature?: boolean;
  student_signature?: boolean;
  parent_signature?: boolean;
}

export const homeworkOptionsApi = {
  get: (classId: number, weekStart: string) =>
    request<HomeworkFicheOptionsItem | null>(`/homework-options?class_id=${classId}&week_start=${weekStart}`),

  save: (body: HomeworkFicheOptionsBody) =>
    request<HomeworkFicheOptionsItem>('/homework-options', { method: 'POST', body: JSON.stringify(body) }),
};

export interface HomeworkStudentWeekItem {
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
  created_at: string;
  updated_at: string;
}

export const homeworkStudentWeekApi = {
  get: (classId: number, studentId: number, weekStart: string) =>
    request<HomeworkStudentWeekItem | null>(`/homework-student-week?class_id=${classId}&student_id=${studentId}&week_start=${weekStart}`),

  list: (classId: number, weekStart: string) =>
    request<HomeworkStudentWeekItem[]>(`/homework-student-week?class_id=${classId}&week_start=${weekStart}`),

  save: (body: { class_id: number; student_id: number; week_start: string; remarks: string; parent_remarks?: boolean; student_remarks?: boolean; teacher_signature?: boolean; student_signature?: boolean; parent_signature?: boolean }) =>
    request<HomeworkStudentWeekItem>('/homework-student-week', { method: 'POST', body: JSON.stringify(body) }),
};

export interface TrackingItem {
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
  per_objectives: string[];
  operational_objectives: string;
  written_by: string;
  present_people: string;
  important_for_replacement: boolean | null;
  created_at: string;
  updated_at: string;
}

export interface TrackingCreateBody {
  school_year_id?: number | null;
  class_id?: number | null;
  student_id?: number;
  student_ids?: number[];
  title?: string;
  description?: string;
  tracking_date: string;
  status?: string;
  custom_status_label?: string;
  source?: string;
  source_homework_id?: number | null;
  discipline?: string;
  custom_discipline?: string;
  per_objectives?: string[];
  operational_objectives?: string;
  written_by?: string;
  present_people?: string;
  important_for_replacement?: boolean;
}

export type TrackingUpdateBody = Partial<TrackingCreateBody>;

// ============================================================
// ENTRETIENS (YP-36 Phase 1)
// ============================================================

export interface InterviewItem {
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
  created_at: string;
  updated_at: string;
  can_edit?: boolean;
  can_comment?: boolean;
}

export type InterviewCreateBody = {
  student_id: number;
  class_id?: number | null;
  interview_date: string;
  interview_time?: string;
  main_subject?: string;
  present_people?: string;
  purposes?: string;
  report?: string;
  important_for_replacement?: boolean;
};

export type InterviewUpdateBody = Partial<InterviewCreateBody>;

export const interviewsApi = {
  list: (params?: { student_id?: number }) => {
    const qs = new URLSearchParams();
    if (params?.student_id) qs.set('student_id', String(params.student_id));
    const query = qs.toString();
    return request<InterviewItem[]>(`/interviews${query ? `?${query}` : ''}`);
  },

  create: (body: InterviewCreateBody) =>
    request<InterviewItem>('/interviews', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: InterviewUpdateBody) =>
    request<InterviewItem>(`/interviews/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/interviews/${id}`, { method: 'DELETE' }),
};

export interface InterviewCommentItem {
  id: number;
  interview_id: number;
  user_id: number;
  author: string;
  role: string;
  comment_date: string;
  comment_time: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface InterviewCommentCreateBody {
  author: string;
  role: string;
  comment_date: string;
  comment_time: string;
  content: string;
}

export type InterviewCommentUpdateBody = Partial<InterviewCommentCreateBody>;

export const INTERVIEW_COMMENT_ROLES = [
  'Titulaire',
  'Enseignant spécialisé',
  'Logopédiste',
  'Psychologue',
  'Psychomotricien',
  'AVS',
  'Intervenant',
  'Autre',
] as const;

export const interviewCommentsApi = {
  list: (interviewId: number) =>
    request<InterviewCommentItem[]>(`/interview-comments?interview_id=${interviewId}`),

  create: (interviewId: number, body: InterviewCommentCreateBody) =>
    request<InterviewCommentItem>(`/interview-comments?interview_id=${interviewId}`, { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: InterviewCommentUpdateBody) =>
    request<InterviewCommentItem>(`/interview-comments/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/interview-comments/${id}`, { method: 'DELETE' }),
};

export const trackingApi = {
  list: (params?: { school_year_id?: number; class_id?: number; student_id?: number; status?: string; source?: string }) => {
    const qs = new URLSearchParams();
    if (params?.school_year_id) qs.set('school_year_id', String(params.school_year_id));
    if (params?.class_id) qs.set('class_id', String(params.class_id));
    if (params?.student_id) qs.set('student_id', String(params.student_id));
    if (params?.status) qs.set('status', params.status);
    if (params?.source) qs.set('source', params.source);
    const query = qs.toString();
    return request<TrackingItem[]>(`/tracking${query ? `?${query}` : ''}`);
  },

  create: (body: TrackingCreateBody) =>
    request<TrackingItem | TrackingItem[]>('/tracking', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: TrackingUpdateBody) =>
    request<TrackingItem>(`/tracking/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/tracking/${id}`, { method: 'DELETE' }),
};

export interface GradeItem {
  id: number;
  evaluation_id: number;
  student_id: number;
  score: number;
  appreciation?: string;
  remark: string;
  status?: string;
  adapted?: boolean;
  created_at: string;
  updated_at: string;
}

// YP-52 : états d'une note. 'graded' = notée (défaut rétrocompatible) ;
// 'not_evaluated' / 'no_requirements' = sans note, exclus des moyennes.
export type GradeStatus = 'graded' | 'not_evaluated' | 'no_requirements';

export const GRADE_STATUSES: { value: GradeStatus; label: string; shortLabel: string }[] = [
  { value: 'graded', label: 'Noté', shortLabel: 'Noté' },
  { value: 'not_evaluated', label: 'Non évalué', shortLabel: 'Non évalué' },
  { value: 'no_requirements', label: "Pas d'exigences scolaires", shortLabel: "Pas d'exig." },
];

export function gradeStatusLabel(status: string | null | undefined): string {
  return GRADE_STATUSES.find((s) => s.value === status)?.label ?? 'Noté';
}

export function gradeHasScore(status: string | null | undefined): boolean {
  return (status ?? 'graded') === 'graded';
}

export type EvaluationType = 'formative' | 'summative' | 'certificative' | 'self';

export const EVALUATION_TYPES: { value: EvaluationType; label: string }[] = [
  { value: 'formative', label: 'Évaluation formative' },
  { value: 'summative', label: 'Évaluation sommative' },
  { value: 'certificative', label: 'Évaluation certificative' },
  { value: 'self', label: 'Autoévaluation' },
];

export function evaluationTypeLabel(t: string): string {
  return EVALUATION_TYPES.find((e) => e.value === t)?.label ?? t;
}

export function countsTowardsAverage(type: string): boolean {
  return type === 'summative' || type === 'certificative';
}

// YP-45 : badge unique standardisé « Adapté », réutilisé partout (évaluations, fiche
// élève, suivis, archives, historique, futurs PDF YP-57). Une seule définition.
export function gradeAdaptedBadgeClass(): string {
  return 'inline-flex items-center rounded-full bg-violet-50 border border-violet-200 px-1.5 py-0.5 text-[10px] font-medium text-violet-700';
}

export function gradeStatusBadgeClass(status: string | null | undefined): string {
  if (status === 'not_evaluated') return 'inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600';
  if (status === 'no_requirements') return 'inline-flex items-center rounded-full bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-[10px] font-medium text-sky-700';
  return '';
}

export interface EvaluationItem {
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
  grades: GradeItem[];
  created_at: string;
  updated_at: string;
}

export interface EvaluationCreateBody {
  school_year_id?: number | null;
  class_id: number;
  title: string;
  discipline?: string;
  custom_discipline?: string;
  evaluation_type?: string;
  evaluation_date: string;
  coefficient?: number;
  semester?: number;
  remarks?: string;
  grades?: { student_id: number; score: number; appreciation?: string; remark?: string; status?: string; adapted?: boolean }[];
}

export type EvaluationUpdateBody = Partial<EvaluationCreateBody>;

export interface GradeSaveBody {
  student_id: number;
  score: number;
  appreciation?: string;
  remark?: string;
  status?: string;
  adapted?: boolean;
}

export const evaluationsApi = {
  list: (params?: { school_year_id?: number; class_id?: number }) => {
    const qs = new URLSearchParams();
    if (params?.school_year_id) qs.set('school_year_id', String(params.school_year_id));
    if (params?.class_id) qs.set('class_id', String(params.class_id));
    const query = qs.toString();
    return request<EvaluationItem[]>(`/evaluations${query ? `?${query}` : ''}`);
  },

  create: (body: EvaluationCreateBody) =>
    request<EvaluationItem>('/evaluations', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: EvaluationUpdateBody) =>
    request<EvaluationItem>(`/evaluations/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  saveGrades: (id: number, grades: GradeSaveBody[]) =>
    request<EvaluationItem>(`/evaluations/${id}/grades`, { method: 'POST', body: JSON.stringify({ grades }) }),

  delete: (id: number) =>
    request<ApiResponse>(`/evaluations/${id}`, { method: 'DELETE' }),
};

export interface CompensationItem {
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
  created_at: string;
  updated_at: string;
}

export interface CompensationBody {
  school_year_id?: number | null;
  evaluation_id: number;
  student_id: number;
  extra_time?: boolean;
  extra_time_minutes?: number;
  computer?: boolean;
  instructions_reread?: boolean;
  instructions_reformulated?: boolean;
  extra_material?: boolean;
  extra_material_desc?: string;
  differentiated_format?: boolean;
  differentiated_format_desc?: string;
  adult_dictation?: boolean;
  other?: boolean;
  other_desc?: string;
  general_remarks?: string;
}

export const COMPENSATION_MEASURES = [
  { key: 'extra_time', label: 'Temps supplémentaire' },
  { key: 'computer', label: 'Ordinateur' },
  { key: 'instructions_reread', label: 'Relecture des consignes' },
  { key: 'instructions_reformulated', label: 'Reformulation des consignes' },
  { key: 'extra_material', label: 'Matériel supplémentaire' },
  { key: 'differentiated_format', label: 'Format différencié' },
  { key: 'adult_dictation', label: "Dictée à l'adulte" },
  { key: 'other', label: 'Autres' },
] as const;

export function hasActiveMeasures(c: CompensationItem | null): boolean {
  if (!c) return false;
  return c.extra_time || c.computer || c.instructions_reread || c.instructions_reformulated ||
    c.extra_material || c.differentiated_format || c.adult_dictation || c.other;
}

export function compensationSummary(c: CompensationItem | null): string[] {
  if (!c) return [];
  const parts: string[] = [];
  if (c.extra_time) parts.push(`Temps supplémentaire${c.extra_time_minutes > 0 ? ` : ${c.extra_time_minutes} min` : ''}`);
  if (c.computer) parts.push('Ordinateur');
  if (c.instructions_reread) parts.push('Relecture des consignes');
  if (c.instructions_reformulated) parts.push('Reformulation des consignes');
  if (c.extra_material) parts.push(`Matériel supplémentaire${c.extra_material_desc ? ` : ${c.extra_material_desc}` : ''}`);
  if (c.differentiated_format) parts.push(`Format différencié${c.differentiated_format_desc ? ` : ${c.differentiated_format_desc}` : ''}`);
  if (c.adult_dictation) parts.push("Dictée à l'adulte");
  if (c.other) parts.push(`Autres${c.other_desc ? ` : ${c.other_desc}` : ''}`);
  return parts;
}

export const compensationsApi = {
  list: (params?: { evaluation_id?: number; student_id?: number; school_year_id?: number }) => {
    const qs = new URLSearchParams();
    if (params?.evaluation_id) qs.set('evaluation_id', String(params.evaluation_id));
    if (params?.student_id) qs.set('student_id', String(params.student_id));
    if (params?.school_year_id) qs.set('school_year_id', String(params.school_year_id));
    const query = qs.toString();
    return request<CompensationItem[]>(`/compensations${query ? `?${query}` : ''}`);
  },

  save: (body: CompensationBody) =>
    request<CompensationItem>('/compensations', { method: 'POST', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/compensations/${id}`, { method: 'DELETE' }),
};

export interface DashboardPreferenceItem {
  id: number;
  user_id: number;
  widgets: WidgetConfig[];
  background: string;
  created_at: string;
  updated_at: string;
}

export interface WidgetConfig {
  id: string;
  type: WidgetType;
  x: number;
  y: number;
  w: number;
  h: number;
  config?: Record<string, unknown>;
  headerColor?: string;
}

export type WidgetType =
  | 'notepad' | 'shortcuts' | 'journal' | 'observations' | 'student-observations'
  | 'tracking' | 'notes' | 'plans' | 'group-generator' | 'clock'
  | 'birthdays' | 'absences' | 'homework' | 'schedule-exceptions' | 'stats'
  | 'reminders' | 'todo' | 'week-plan' | 'recent-evaluations' | 'quick-actions'
  | 'links' | 'material';

export const WIDGET_CATALOG: { type: WidgetType; label: string; description: string; defaultW: number; defaultH: number }[] = [
  { type: 'notepad', label: 'Bloc-notes', description: 'Écrire librement, plusieurs notes, sauvegarde auto', defaultW: 3, defaultH: 3 },
  { type: 'shortcuts', label: 'Raccourcis', description: 'Accès rapide aux modules', defaultW: 3, defaultH: 2 },
  { type: 'journal', label: 'Journal du jour', description: 'Leçons du jour et exceptions', defaultW: 3, defaultH: 3 },
  { type: 'observations', label: 'Dernières observations', description: 'Toutes / par classe / par élève', defaultW: 3, defaultH: 3 },
  { type: 'student-observations', label: 'Observations d\'un élève', description: 'Choisir un élève spécifique', defaultW: 3, defaultH: 3 },
  { type: 'tracking', label: 'Suivis des élèves', description: 'Récents, à corriger, non remis', defaultW: 3, defaultH: 3 },
  { type: 'notes', label: 'Notes', description: 'Évaluations, moyennes, notes manquantes', defaultW: 3, defaultH: 3 },
  { type: 'plans', label: 'Plans de classe', description: 'Ouvrir rapidement un plan', defaultW: 3, defaultH: 2 },
  { type: 'group-generator', label: 'Générateur de groupes', description: 'Groupes aléatoires par classe', defaultW: 3, defaultH: 3 },
  { type: 'clock', label: 'Horloge', description: 'Heure, date, jour en temps réel', defaultW: 2, defaultH: 2 },
  { type: 'birthdays', label: 'Anniversaires', description: 'Du jour et de la semaine', defaultW: 3, defaultH: 2 },
  { type: 'absences', label: 'Absences du jour', description: 'Absences, classe, élève, motif', defaultW: 3, defaultH: 3 },
  { type: 'homework', label: 'Devoirs en attente', description: 'Devoirs non rendus', defaultW: 3, defaultH: 3 },
  { type: 'schedule-exceptions', label: 'Exceptions d\'horaires', description: 'Piscine, sorties, camps à venir', defaultW: 3, defaultH: 3 },
  { type: 'stats', label: 'Statistiques rapides', description: 'Classes, élèves, obs, absences...', defaultW: 3, defaultH: 2 },
  { type: 'reminders', label: 'Rappels', description: 'Rappels avec alertes sonores, partagés ou privés', defaultW: 3, defaultH: 3 },
  { type: 'todo', label: 'To-do list', description: 'Tâches personnelles, cochables et modifiables', defaultW: 3, defaultH: 3 },
  { type: 'week-plan', label: 'Plan de semaine', description: 'Vue synthétique de la semaine à venir', defaultW: 3, defaultH: 4 },
  { type: 'recent-evaluations', label: 'Dernières évaluations', description: 'Évaluations récentes : titre, classe, date', defaultW: 3, defaultH: 3 },
  { type: 'quick-actions', label: 'Création rapide', description: 'Nouvelle observation, évaluation, journal, absence', defaultW: 3, defaultH: 2 },
  { type: 'links', label: 'Liens', description: 'Raccourcis personnalisés : nom, couleur, URL (plusieurs widgets possibles)', defaultW: 3, defaultH: 3 },
  { type: 'material', label: 'Matériel', description: 'Liste de matériel à commander, coché = commandé', defaultW: 3, defaultH: 3 },
];

export const dashboardPreferencesApi = {
  get: () =>
    request<DashboardPreferenceItem | { widgets: []; background: string }>('/dashboard-preferences'),

  save: (body: { widgets?: WidgetConfig[]; background?: string }) =>
    request<DashboardPreferenceItem>('/dashboard-preferences', { method: 'PUT', body: JSON.stringify(body) }),
};

// YP-96C : widget → module requis. Un widget non listé n'expose aucune donnée
// de module (notes personnelles, horloge, liens...) et reste disponible à tout
// Alias. L'interface d'un Alias n'affiche que les widgets dont le module est
// autorisé ; les données restent de toute façon protégées côté serveur.
export const WIDGET_REQUIRED_MODULE: Partial<Record<WidgetType, string>> = {
  journal: 'journal',
  observations: 'observations',
  'student-observations': 'observations',
  tracking: 'suivi',
  notes: 'notes',
  'recent-evaluations': 'notes',
  plans: 'plans',
  'group-generator': 'students',
  birthdays: 'students',
  absences: 'absences',
  homework: 'devoirs',
  'schedule-exceptions': 'exceptions',
  stats: 'classes',
  'quick-actions': 'students',
  'week-plan': 'schedules',
  material: 'classes',
};

// ============================================================
// PER OBJECTIVES
// ============================================================

export const PER_CYCLES = ['Cycle 1', 'Cycle 2', 'Cycle 3'] as const;
export const PER_DISCIPLINES = [
  'Langues',
  'Mathématiques et Sciences de la nature',
  'Sciences humaines et sociales',
  'Arts',
  'Corps et mouvement',
  'Éducation numérique',
  'Formation générale',
] as const;

export interface PerObjectiveItem {
  id: number;
  user_id: number;
  code: string;
  title: string;
  cycle: string;
  discipline: string;
  domain: string;
  created_at: string;
  updated_at: string;
}

export interface PerObjectiveBody {
  code?: string;
  title?: string;
  cycle?: string;
  discipline?: string;
  domain?: string;
}

export const perObjectivesApi = {
  list: (params?: { cycle?: string; discipline?: string; domain?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.cycle) qs.set('cycle', params.cycle);
    if (params?.discipline) qs.set('discipline', params.discipline);
    if (params?.domain) qs.set('domain', params.domain);
    if (params?.search) qs.set('search', params.search);
    const query = qs.toString();
    return request<PerObjectiveItem[]>(`/per-objectives${query ? `?${query}` : ''}`);
  },

  create: (body: PerObjectiveBody) =>
    request<PerObjectiveItem>('/per-objectives', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<PerObjectiveBody>) =>
    request<PerObjectiveItem>(`/per-objectives/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/per-objectives/${id}`, { method: 'DELETE' }),
};

export interface ShareModuleEntry {
  module: string;
  permission: 'read' | 'write';
}

export interface ShareClassNameEntry {
  id: number;
  name: string;
  level: string;
}

export interface ShareItem {
  id: number;
  owner_user_id: number;
  recipient_user_id: number;
  school_year_id: number | null;
  target_school_year_id: number | null;
  permission: 'read' | 'write';
  accepted: boolean;
  created_at: string;
  updated_at: string;
  recipient_name?: string;
  recipient_email?: string;
  owner_name?: string;
  owner_email?: string;
  class_ids: number[];
  class_names: ShareClassNameEntry[];
  direction: 'sent' | 'received';
}

export interface ShareBody {
  recipient_email: string;
  class_ids: number[];
  permission: 'read' | 'write';
}

export interface ShareUserResult {
  id: number;
  firstname: string;
  lastname: string;
  email: string;
}

export const SHARE_MODULE_LABELS: Record<string, string> = {
  classes: 'Classes',
  students: 'Élèves',
  plans: 'Plans de classe',
  schedules: 'Horaires',
  schedule_exceptions: "Exceptions d'horaires",
  journal: 'Journal',
  observations: 'Observations',
  absences: 'Absences',
  homework: 'Devoirs',
  tracking: 'Suivi',
  evaluations: 'Notes',
  per_objectives: 'Objectifs PER associés',
  student_dossier: 'Dossiers élèves',
};

export const sharesApi = {
  searchUsers: (q: string) =>
    request<ShareUserResult[]>(`/shares/users/search?q=${encodeURIComponent(q)}`),

  list: (type: 'sent' | 'received') =>
    request<ShareItem[]>(`/shares?type=${type}`),

  get: (id: number) =>
    request<ShareItem>(`/shares/${id}`),

  create: (body: ShareBody) =>
    request<ShareItem>('/shares', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: Partial<ShareBody>) =>
    request<ShareItem>(`/shares/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  accept: (id: number, targetSchoolYearId: number) =>
    request<ShareItem>(`/shares/${id}/accept`, { method: 'POST', body: JSON.stringify({ target_school_year_id: targetSchoolYearId }) }),

  decline: (id: number) =>
    request<ShareItem>(`/shares/${id}/decline`, { method: 'POST' }),

  delete: (id: number) =>
    request<ApiResponse>(`/shares/${id}`, { method: 'DELETE' }),
};

// ============================================================
// PASSATION — Student file transfer (export/import/archives)
// ============================================================

export interface PassationFile {
  format_version: number;
  exported_at: string;
  source_school_year: { name: string; start_date: string; end_date: string };
  student: {
    lastname: string;
    firstname: string;
    birthdate: string;
    gender: string;
    notes: string;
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
  };
  contacts: StudentContactItem[];
  supports: StudentSupportItem[];
  compensations: any[];
  observations: any[];
  trackings: any[];
  evaluations: any[];
  absences: any[];
  documents: PassationDocument[];
  capability_reports?: any[];
  behavior_reports?: any[];
  // YP-94G : entretiens (champ additif, absent des fichiers exportés avant YP-94G)
  interviews?: PassationInterviewFile[];
  notes?: ArchivedSemesterAverage[];
  summary: {
    observations: number;
    trackings: number;
    absences: number;
    evaluations: number;
    documents: number;
    behavior_reports?: number;
    interviews?: number;
    attention_points: string[];
  };
}

export interface PassationInterviewFile {
  source_id: number;
  passation_key: string;
  source_author: string;
  interview_date: string;
  interview_time: string;
  main_subject: string;
  present_people: string;
  purposes: string;
  report: string;
  important_for_replacement: boolean | null;
  created_at: string;
  updated_at: string;
  source_class_name: string;
  source_school_year_name: string;
  comments: {
    source_id: number;
    author: string;
    role: string;
    comment_date: string;
    comment_time: string;
    content: string;
    created_at: string;
  }[];
}

export interface PassationDocument {
  id: number;
  name: string;
  file_type: string;
  mime_type: string;
  size_bytes: number;
  content_base64?: string;
  created_at: string;
}

export interface ArchivedSemesterAverage {
  semester: number;
  disciplines: Record<string, { official: number; real: number }>;
  overall: { official: number; real: number } | null;
}

export interface StudentArchiveSummary {
  id: number;
  student_id: number;
  school_year_name: string;
  imported_at: string;
  summary: PassationFile['summary'];
}

export interface StudentArchiveDetail {
  id: number;
  student_id: number;
  school_year_name: string;
  source_year_start_date: string;
  source_year_end_date: string;
  imported_at: string;
  data: {
    observations: any[];
    trackings: any[];
    evaluations: any[];
    absences: any[];
    compensations: any[];
    supports: any[];
    behavior_reports?: any[];
    interviews?: PassationInterviewFile[];
    notes?: ArchivedSemesterAverage[];
  };
  summary: PassationFile['summary'];
  documents: PassationDocument[];
}

export interface PassationImportResult {
  message: string;
  student: StudentItem;
  archive_id: number;
  archive_year: string;
}

export const passationApi = {
  exportUrl: (studentId: number) =>
    `${API_URL}/passation/${studentId}/export`,

  export: async (studentId: number): Promise<PassationFile> => {
    const token = localStorage.getItem('yxoria_token');
    const res = await fetch(`${API_URL}/passation/${studentId}/export`, {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Erreur lors de l\'export');
    }
    return res.json();
  },

  import: (classId: number, passation: PassationFile) =>
    request<PassationImportResult>('/passation/import', {
      method: 'POST',
      body: JSON.stringify({ class_id: classId, passation }),
    }),

  listArchives: (studentId: number) =>
    request<StudentArchiveSummary[]>(`/passation/${studentId}/archives`),

  getArchive: (studentId: number, archiveId: number) =>
    request<StudentArchiveDetail>(`/passation/${studentId}/archives/${archiveId}`),

  listDocuments: (studentId: number) =>
    request<PassationDocument[]>(`/passation/${studentId}/documents`),

  uploadDocument: (studentId: number, body: { name: string; file_type: string; mime_type: string; content_base64: string }) =>
    request<PassationDocument>(`/passation/${studentId}/documents`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  deleteDocument: (studentId: number, docId: number) =>
    request<ApiResponse>(`/passation/${studentId}/documents/${docId}`, { method: 'DELETE' }),

  downloadDocumentUrl: (studentId: number, docId: number) =>
    `${API_URL}/passation/${studentId}/documents/${docId}/download`,
};

// ============================================================
// REMINDERS
// ============================================================

export interface ReminderItem {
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
  created_at: string;
  updated_at: string;
}

export interface ReminderCreateBody {
  title: string;
  description?: string;
  reminder_date: string;
  reminder_time?: string;
  class_id?: number | null;
  schedule_id?: number | null;
  slot_id?: string | null;
  source?: string;
}

export type ReminderUpdateBody = Partial<ReminderCreateBody> & { triggered?: boolean };

export const remindersApi = {
  list: (params?: { class_id?: number; reminder_date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.class_id) qs.set('class_id', String(params.class_id));
    if (params?.reminder_date) qs.set('reminder_date', params.reminder_date);
    const query = qs.toString();
    return request<ReminderItem[]>(`/reminders${query ? `?${query}` : ''}`);
  },

  create: (body: ReminderCreateBody) =>
    request<ReminderItem>('/reminders', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: ReminderUpdateBody) =>
    request<ReminderItem>(`/reminders/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/reminders/${id}`, { method: 'DELETE' }),
};

// ─── Todo Tasks (widget To-do list) ──────────────────────────────────
export interface TodoTaskItem {
  id: number;
  user_id: number;
  title: string;
  done: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export const todosApi = {
  list: () =>
    request<TodoTaskItem[]>('/todos'),

  create: (body: { title: string }) =>
    request<TodoTaskItem>('/todos', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: { title?: string; done?: boolean; sort_order?: number }) =>
    request<TodoTaskItem>(`/todos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/todos/${id}`, { method: 'DELETE' }),
};

// ─── Carnet Notes (onglet Carnet) ────────────────────────────────────
export interface CarnetNoteItem {
  id: number;
  user_id: number;
  content: string;
  important_for_replacement: boolean | null;
  class_id: number | null;
  created_at: string;
  updated_at: string;
}

export const carnetApi = {
  list: () =>
    request<CarnetNoteItem[]>('/carnet'),

  create: (body: { content: string; important_for_replacement?: boolean; class_id?: number | null }) =>
    request<CarnetNoteItem>('/carnet', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: { content: string; important_for_replacement?: boolean; class_id?: number | null }) =>
    request<CarnetNoteItem>(`/carnet/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/carnet/${id}`, { method: 'DELETE' }),
};

// ─── Day Summaries (résumés de journée du Carnet) ────────────────────
export interface DaySummaryItem {
  id: number;
  user_id: number;
  summary_date: string;
  content: string;
  class_id: number | null;
  created_at: string;
  updated_at: string;
}

export const daySummariesApi = {
  list: () =>
    request<DaySummaryItem[]>('/day-summaries'),

  create: (body: { summary_date: string; content: string; class_id?: number | null }) =>
    request<DaySummaryItem>('/day-summaries', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: number, body: { summary_date?: string; content?: string; class_id?: number | null }) =>
    request<DaySummaryItem>(`/day-summaries/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: number) =>
    request<ApiResponse>(`/day-summaries/${id}`, { method: 'DELETE' }),
};

// ─── User Preferences (server-synced) ────────────────────────────────
export interface UserPreferenceData {
  theme: string;
  menu_order: string[];
  menu_hidden: string[];
  notes_pref: { showDetailedAverages: boolean; showOverallAverage: boolean };
  reminders_pref: { soundEnabled: boolean; repeatCount: number };
  active_school_year_id?: number | null;
  is_specialist?: boolean;
  // YX-BACKUP-01 : préférences de sauvegarde utilisateur (phase 1 : interface seule).
  backup_pref?: {
    autoEnabled: boolean;
    autoTime: string;
    lastBackupAt: string | null;
    // YX-BACKUP-04 : historique minimal de la dernière sauvegarde automatique
    lastAutoBackup?: { at: string; status: 'success' | 'failed'; filename: string | null } | null;
  } | null;
}

export const userPreferencesApi = {
  get: () => request<UserPreferenceData>('/user-preferences'),
  update: (body: Partial<UserPreferenceData>) =>
    request<UserPreferenceData>('/user-preferences', { method: 'PUT', body: JSON.stringify(body) }),
};

// ─── Backup (admin) ───────────────────────────────────────────────────
export interface BackupFileItem {
  filename: string;
  size: number;
  createdDate: string;
  auto: boolean;
}

export interface BackupCreateResult {
  filename: string;
  path: string;
  meta: {
    date: string;
    version: string;
    counts: Record<string, number>;
  };
}

export interface AutoBackupConfig {
  enabled: boolean;
  frequency: 'daily' | 'weekly' | 'disabled';
  time: string;
  maxKeep: number;
}

export const backupApi = {
  create: () => request<BackupCreateResult>('/backup/create', { method: 'POST' }),
  list: () => request<BackupFileItem[]>('/backup/list'),
  download: async (filename: string) => {
    const token = tokenStorage.get();
    const res = await fetch(`${API_URL}/backup/download/${encodeURIComponent(filename)}`, {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Erreur lors du téléchargement');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },
  delete: (filename: string) =>
    request<ApiResponse>(`/backup/${encodeURIComponent(filename)}`, { method: 'DELETE' }),
  restore: (base64: string) =>
    request<{ message: string; meta: unknown }>('/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ base64 }),
    }),
  autoRun: () => request<BackupCreateResult>('/backup/auto/run', { method: 'POST' }),
  getAutoConfig: () => request<AutoBackupConfig>('/backup/auto/config'),
  setAutoConfig: (body: Partial<AutoBackupConfig>) =>
    request<AutoBackupConfig>('/backup/auto/config', { method: 'PUT', body: JSON.stringify(body) }),
};

// YX-BACKUP-02 : export des données de l'utilisateur connecté (fichier .yxoria, lecture seule)
export const userBackupApi = {
  export: async () => {
    const token = tokenStorage.get();
    const res = await fetch(`${API_URL}/user-backup/export`, {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Erreur lors de la création de la sauvegarde');
    }
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^";]+)"?/);
    const filename = match?.[1] || 'yxoria-backup.yxoria';
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return filename;
  },

  // YX-BACKUP-03 : analyse d'un fichier .yxoria (aucune écriture côté serveur)
  analyze: async (file: File) => {
    const base64 = await fileToBase64String(file);
    return request<{ summary: BackupSummary }>('/user-backup/analyze', {
      method: 'POST',
      body: JSON.stringify({ base64 }),
    });
  },

  // YX-BACKUP-03 : restauration (sauvegarde de sécurité créée automatiquement côté serveur)
  restore: async (file: File) => {
    const base64 = await fileToBase64String(file);
    return request<{ message: string; safety_backup: string; restored: BackupSummary }>('/user-backup/restore', {
      method: 'POST',
      body: JSON.stringify({ base64 }),
    });
  },
};

export interface BackupSummary {
  version: number;
  created_at: string;
  counts: {
    classes: number;
    students: number;
    observations: number;
    evaluations: number;
    trackings: number;
    interviews: number;
    capability_reports: number;
  };
}

async function fileToBase64String(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

// YP-90B : centre de notifications globales (admin → tous les utilisateurs).
export type NotificationType = 'info' | 'update' | 'important';

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: NotificationType;
  link: string | null;
  is_pinned: boolean;
  is_mandatory: boolean;
  is_published: boolean;
  author_user_id: number | null;
  created_at: string;
  updated_at: string;
  read?: boolean;
}

export interface NotificationCenterSettings {
  academy_url: string;
}

// YP-93D : notification collaborative (une ligne par destinataire).
// Champs renvoyés par GET /api/collaboration-notifications ; le contenu
// (title/body) est générique côté serveur, sans donnée sensible.
export interface CollaborationNotificationItem {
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
  read_at: string | null;
  created_at: string;
  updated_at: string;
  read?: boolean;
}

// YP-93F1 : notification volontaire des collègues après une sauvegarde confirmée.
export interface CollaborationNotifyBody {
  module: 'observation' | 'tracking' | 'absence' | 'homework' | 'evaluation' | 'capability' | 'behavior' | 'interview' | 'carnet_note' | 'carnet_summary';
  record_id: number;
  class_id: number;
  action?: 'created' | 'updated';
  idempotency_key?: string;
}

export interface CollaborationNotifyResponse {
  created: number;
  recipients?: number[];
  already_sent?: boolean;
}

export interface NotificationInput {
  title?: string;
  message?: string;
  type?: NotificationType;
  link?: string | null;
  is_pinned?: boolean;
  is_mandatory?: boolean;
  is_published?: boolean;
}

export const notificationsApi = {
  // Utilisateur : notifications publiées + état de lecture personnel
  list: () => request<NotificationItem[]>('/notifications'),
  markRead: (id: number) => request<{ ok: boolean }>(`/notifications/${id}/read`, { method: 'PUT' }),
  markAllRead: () => request<{ ok: boolean }>('/notifications/read-all', { method: 'PUT' }),
  getSettings: () => request<NotificationCenterSettings>('/notifications/settings'),

  // YP-93D : notifications collaboratives (une ligne par destinataire).
  // Source distincte des annonces administrateur ; fusion visuelle côté client.
  listCollaborative: () => request<CollaborationNotificationItem[]>('/collaboration-notifications'),
  markCollaborativeRead: (id: number) => request<{ ok: boolean }>(`/collaboration-notifications/${id}/read`, { method: 'PUT' }),
  markAllCollaborativeRead: () => request<{ ok: boolean }>('/collaboration-notifications/read-all', { method: 'PUT' }),

  // YP-93F1 : envoi volontaire (bouton « Notifier mes collègues »). Le serveur
  // revérifie visibilité, droits et destinataires ; idempotent via la clé.
  notifyCollaborative: (body: CollaborationNotifyBody) =>
    request<CollaborationNotifyResponse>('/collaboration-notifications', { method: 'POST', body: JSON.stringify(body) }),

  // Administration (réservée au rôle admin côté serveur)
  adminList: () => request<NotificationItem[]>('/notifications/admin/all'),
  create: (body: NotificationInput) =>
    request<NotificationItem>('/notifications', { method: 'POST', body: JSON.stringify(body) }),
  update: (id: number, body: NotificationInput) =>
    request<NotificationItem>(`/notifications/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (id: number) => request<{ message: string }>(`/notifications/${id}`, { method: 'DELETE' }),
  updateSettings: (body: NotificationCenterSettings) =>
    request<{ setting_key: string; setting_value: string }>('/notifications/settings', { method: 'PUT', body: JSON.stringify(body) }),
};
