import mongoose, { type Document, type Model, type Types } from "mongoose";
import { normalizeRole, type CanonicalRole, type StoredRole, STORED_ROLES } from "../utils/role.js";

export interface ISeekerProfile {
  headline?: string;
  skills?: string[];
  resumeUrl?: string;
  bio?: string;
  experienceYears?: number;
  education?: string;
  expectedPayMin?: number;
}

export interface IEmployerProfile {
  businessName?: string;
  contactPhone?: string;
  location?: { type: "Point"; coordinates: [number, number] };
  address?: string;
  description?: string;
}

export interface IUserModeration {
  reasonCode: string;
  note?: string;
  by?: Types.ObjectId;
  at?: Date;
  until?: Date;
}

export interface IUser extends Document {
  roles: StoredRole[];
  activeRole: StoredRole;
  role: StoredRole; // Virtual getter/setter for backward compatibility
  status: "active" | "suspended" | "banned";
  moderation?: IUserModeration;
  tokenVersion: number;
  alertCount?: number;
  fullName: string;
  email: string;
  emailNormalized?: string;
  phone?: string;
  password?: string;
  emailVerified: boolean;
  verificationToken?: string;
  verificationTokenExpiresAt?: Date;
  resetPasswordToken?: string;
  resetPasswordExpiresAt?: Date;
  totpSecret?: string;
  totpEnabled?: boolean;
  totpRecoveryCodes?: string[];
  totpLastUsedStep?: number;
  googleId?: string;
  authProvider: "local" | "google";
  location: string;
  geoLocation?: { type: "Point"; coordinates: [number, number] };
  companyName?: string;
  jobTitle?: string;
  skills?: string[];
  preferredRadius?: number;
  preferredLanguage?: "en" | "hi" | "mr";
  seekerProfile?: ISeekerProfile;
  employerProfile?: IEmployerProfile;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new mongoose.Schema<IUser>(
  {
    roles: {
      type: [String],
      enum: STORED_ROLES,
      default: ["seeker"],
      validate: {
        validator: (v: string[]) =>
          Array.isArray(v) && v.length > 0 && new Set(v).size === v.length,
        message: "Roles must be a non-empty array with unique values",
      },
    },
    activeRole: {
      type: String,
      enum: STORED_ROLES,
      default: "seeker",
    },
    status: {
      type: String,
      enum: ["active", "suspended", "banned"],
      default: "active",
      index: true,
    },
    moderation: {
      reasonCode: { type: String },
      note: { type: String },
      by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      at: { type: Date },
      until: { type: Date },
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    alertCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    fullName: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    emailNormalized: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },
    phone: { type: String, trim: true },
    password: { type: String },
    emailVerified: { type: Boolean, default: false },
    verificationToken: { type: String, select: false },
    verificationTokenExpiresAt: { type: Date, select: false },
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpiresAt: { type: Date, select: false },
    totpSecret: { type: String, select: false },
    totpEnabled: { type: Boolean, default: false },
    totpRecoveryCodes: { type: [String], select: false, default: [] },
    totpLastUsedStep: { type: Number, select: false },
    googleId: { type: String },
    authProvider: { type: String, enum: ["local", "google"], default: "local" },
    location: { type: String, required: true, trim: true },
    geoLocation: {
      type: { type: String, enum: ["Point"] },
      coordinates: { type: [Number] },
    },
    companyName: { type: String, trim: true },
    jobTitle: { type: String, trim: true },
    skills: [{ type: String }],
    preferredRadius: { type: Number, default: 25 },
    preferredLanguage: {
      type: String,
      enum: ["en", "hi", "mr"],
      default: "en",
    },
    seekerProfile: {
      headline: { type: String, trim: true },
      skills: [{ type: String }],
      resumeUrl: { type: String, trim: true },
      bio: { type: String, trim: true },
      experienceYears: { type: Number },
      education: { type: String, trim: true },
      expectedPayMin: { type: Number },
    },
    employerProfile: {
      businessName: { type: String, trim: true },
      contactPhone: { type: String, trim: true },
      location: {
        type: { type: String, enum: ["Point"] },
        coordinates: { type: [Number] },
      },
      address: { type: String, trim: true },
      description: { type: String, trim: true },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual legacy role getter/setter
userSchema
  .virtual("role")
  .get(function (this: IUser) {
    return this.activeRole || (this.roles && this.roles[0]) || "seeker";
  })
  .set(function (this: IUser, val: unknown) {
    const norm = normalizeRole(val);
    if (norm) {
      if (!this.roles || this.roles.length === 0) {
        this.roles = [norm];
      } else if (!this.roles.includes(norm)) {
        this.roles.push(norm);
      }
      this.activeRole = norm;
    }
  });

// Pre-validate hook: activeRole must always be in roles
userSchema.pre("validate", function (this: IUser, next) {
  if (this.roles && this.roles.length > 0) {
    if (!this.activeRole || !this.roles.includes(this.activeRole)) {
      this.activeRole = this.roles[0] as StoredRole;
    }
  } else {
    this.roles = ["seeker"];
    this.activeRole = "seeker";
  }
  next();
});

userSchema.index({ geoLocation: "2dsphere" }, { sparse: true });
userSchema.index({ googleId: 1 }, { sparse: true });
userSchema.index({ verificationToken: 1 }, { sparse: true });
userSchema.index({ resetPasswordToken: 1 }, { sparse: true });
userSchema.index({ roles: 1 });

export const UserModel: Model<IUser> =
  mongoose.models["User"] ?? mongoose.model<IUser>("User", userSchema);
