// Shared types for admin dashboard components

export interface FeatureToggle {
  id: string;
  hospitalId: string;
  digitalPrescriptions: boolean;
  aiSummaries: boolean;
  queueSwapping: boolean;
  smsNotifications: boolean;
  onlinePayments: boolean;
  reviews: boolean;
  digitalCaseCards: boolean;
  conversationRecording: boolean;
  campSystem: boolean;
  locationAwareAlerts: boolean;
  walkInRequiresPayment: boolean;
}

export interface Schedule {
  id?: string;
  dayOfWeek: number; // 0=Sun…6=Sat
  startTime: string; // "HH:MM"
  endTime: string;
}

export interface DoctorBreak {
  id?: string;
  label: string;
  startTime: string;
  endTime: string;
}

export interface Doctor {
  id: string;
  specialization: string;
  qualification: string;
  defaultAvgConsultMins: number;
  user: { name: string; phone?: string };
  schedules: Schedule[];
  breaks: DoctorBreak[];
}

export interface Department {
  id: string;
  name: string;
  description?: string;
  _count: { doctors: number };
  doctors: Doctor[];
}

export interface ReceptionistDept {
  departmentId: string;
  department: { name: string };
}

export interface StaffUser {
  id: string;
  name: string;
  role: string;
  auth?: { email: string };
  receptionist?: { id: string; departments: ReceptionistDept[] };
  doctor?: { id: string; specialization: string };
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId?: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
  actor?: { name: string; role: string };
}

export interface HospitalSummary {
  id: string;
  name: string;
  city: string;
  state: string;
  isVerified: boolean;
  phone: string;
  email: string;
  _count: { departments: number; users: number; camps?: number };
  featureToggle?: FeatureToggle;
  subscription?: { plan: string };
}

export interface HospitalDetail extends HospitalSummary {
  addressLine1: string;
  pincode: string;
  registrationNumber: string;
  followUpValidityDays: number;
  departments: Department[];
  users: StaffUser[];
  createdAt: string;
}
