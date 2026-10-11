import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { FIXED_DATASET_JOBS, EMPLOYER_A_DEF, EMPLOYER_B_DEF } from "./fixtures/dataset.js";

export default async function globalSetup(): Promise<void> {
  const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/jobnearby_e2e";
  console.log(`\n[E2E Global Setup] Initializing test database at: ${uri}`);

  await mongoose.connect(uri);

  const { UserModel } = await import("../../apps/server/src/models/user.model.js");
  const { BusinessModel } = await import("../../apps/server/src/models/business.model.js");
  const { JobModel } = await import("../../apps/server/src/models/job.model.js");
  const { ApplicationModel } = await import("../../apps/server/src/models/application.model.js");
  const { NotificationModel } = await import("../../apps/server/src/models/notification.model.js");
  const { JobAlertModel } = await import("../../apps/server/src/models/job-alert.model.js");
  const { SeekerProfileModel } = await import("../../apps/server/src/models/seeker-profile.model.js");
  const { SavedJobModel } = await import("../../apps/server/src/models/saved-job.model.js");

  // 1. Reset collections
  await Promise.all([
    UserModel.deleteMany({}),
    BusinessModel.deleteMany({}),
    JobModel.deleteMany({}),
    ApplicationModel.deleteMany({}),
    NotificationModel.deleteMany({}),
    JobAlertModel.deleteMany({}),
    SeekerProfileModel.deleteMany({}),
    SavedJobModel.deleteMany({}),
  ]);

  // 2. Ensure 2dsphere and other indexes are synchronized
  await Promise.all([
    JobModel.syncIndexes(),
    BusinessModel.syncIndexes(),
    JobAlertModel.syncIndexes(),
    ApplicationModel.syncIndexes(),
    UserModel.syncIndexes(),
  ]);

  // 3. Create Verified Employers A and B
  const passwordHash = await bcrypt.hash("JobNearby@123!", 10);

  const employerA = await UserModel.create({
    fullName: EMPLOYER_A_DEF.fullName,
    email: EMPLOYER_A_DEF.email,
    passwordHash,
    role: "recruiter",
    roles: ["recruiter"],
    phone: EMPLOYER_A_DEF.phone,
    location: EMPLOYER_A_DEF.address,
    emailVerified: true,
    employerProfileComplete: true,
    employerProfile: {
      businessName: EMPLOYER_A_DEF.businessName,
      contactPhone: EMPLOYER_A_DEF.phone,
      address: EMPLOYER_A_DEF.address,
      location: {
        type: "Point",
        coordinates: [EMPLOYER_A_DEF.location.lng, EMPLOYER_A_DEF.location.lat],
      },
    },
  });

  const businessA = await BusinessModel.create({
    ownerUserId: employerA._id,
    name: EMPLOYER_A_DEF.businessName,
    category: EMPLOYER_A_DEF.category,
    address: EMPLOYER_A_DEF.address,
    location: {
      type: "Point",
      coordinates: [EMPLOYER_A_DEF.location.lng, EMPLOYER_A_DEF.location.lat],
    },
    verification: { status: "verified" },
  });

  const employerB = await UserModel.create({
    fullName: EMPLOYER_B_DEF.fullName,
    email: EMPLOYER_B_DEF.email,
    passwordHash,
    role: "recruiter",
    roles: ["recruiter"],
    phone: EMPLOYER_B_DEF.phone,
    location: EMPLOYER_B_DEF.address,
    emailVerified: true,
    employerProfileComplete: true,
    employerProfile: {
      businessName: EMPLOYER_B_DEF.businessName,
      contactPhone: EMPLOYER_B_DEF.phone,
      address: EMPLOYER_B_DEF.address,
      location: {
        type: "Point",
        coordinates: [EMPLOYER_B_DEF.location.lng, EMPLOYER_B_DEF.location.lat],
      },
    },
  });

  const businessB = await BusinessModel.create({
    ownerUserId: employerB._id,
    name: EMPLOYER_B_DEF.businessName,
    category: EMPLOYER_B_DEF.category,
    address: EMPLOYER_B_DEF.address,
    location: {
      type: "Point",
      coordinates: [EMPLOYER_B_DEF.location.lng, EMPLOYER_B_DEF.location.lat],
    },
    verification: { status: "verified" },
  });

  // 4. Populate 18 fixed dataset jobs
  const jobDocs = FIXED_DATASET_JOBS.map((j) => {
    const isOwnerA = j.ownerKey === "A";
    const employer = isOwnerA ? employerA : employerB;
    const business = isOwnerA ? businessA : businessB;

    const categoryName =
      j.category === "Retail"
        ? "Retail & Shop Assistant"
        : j.category === "Salon"
        ? "Salon & Beauty"
        : "Delivery & Driving";

    return {
      title: j.title,
      company: business.name,
      businessId: business._id,
      recruiter: employer._id,
      postedBy: employer._id,
      category: categoryName,
      audience: "local" as const,
      type: j.type,
      description: j.description,
      location: j.location,
      latitude: j.lat,
      longitude: j.lng,
      geoLocation: {
        type: "Point" as const,
        coordinates: [j.lng, j.lat] as [number, number], // GeoJSON order: lng first
      },
      pay: j.pay,
      skills: j.skills,
      status: "active" as const,
      isActive: true,
      fanoutStatus: "done" as const,
    };
  });

  await JobModel.insertMany(jobDocs);
  const count = await JobModel.countDocuments();
  console.log(`[E2E Global Setup] Successfully created 2 employers and ${count} deterministic jobs with 2dsphere indexes.\n`);

  await mongoose.disconnect();
}
