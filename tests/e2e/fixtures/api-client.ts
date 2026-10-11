import type { APIRequestContext } from "@playwright/test";

export interface TestUser {
  id: string;
  email: string;
  password: string;
  fullName: string;
  role: "seeker" | "recruiter";
  roles: ("seeker" | "recruiter")[];
  token: string;
  refreshToken?: string;
}

function extractRefreshToken(res: { headersArray: () => { name: string; value: string }[] }): string | undefined {
  const headers = res.headersArray();
  for (const h of headers) {
    if (h.name.toLowerCase() === "set-cookie") {
      const match = h.value.match(/refreshToken=([^;]+)/);
      if (match && match[1]) {
        return match[1];
      }
    }
  }
  return undefined;
}

export class E2EApiClient {
  private request: APIRequestContext;
  private apiUrl: string;

  constructor(request: APIRequestContext, apiUrl: string) {
    this.request = request;
    this.apiUrl = apiUrl.replace(/\/$/, "");
  }

  async createUser(options: {
    role: "seeker" | "recruiter";
    verified?: boolean;
    fullName?: string;
    email?: string;
    password?: string;
    phone?: string;
    location?: string;
  }): Promise<TestUser> {
    const id = Math.random().toString(36).substring(2, 9);
    const email = options.email ?? `user.${id}@jobnearby.test`;
    const password = options.password ?? "JobNearby@123!";
    const fullName = options.fullName ?? (options.role === "recruiter" ? `Employer ${id}` : `Candidate ${id}`);
    const phone = options.phone ?? `9822${Math.floor(100000 + Math.random() * 900000)}`;

    const regRes = await this.request.post(`${this.apiUrl}/api/auth/register`, {
      data: {
        email,
        password,
        fullName,
        role: options.role,
        phone,
        location: options.location ?? "Kothrud, Pune",
        turnstileToken: "1x00000000000000000000AA",
      },
    });

    if (!regRes.ok()) {
      const err = await regRes.text();
      throw new Error(`Failed to register test user ${email}: ${regRes.status()} - ${err}`);
    }

    const regData = (await regRes.json()) as { token: string; user: { id: string; role: "seeker" | "recruiter"; roles?: ("seeker" | "recruiter")[] } };
    let token = regData.token;
    let refreshToken = extractRefreshToken(regRes);

    // Verify email if requested (default true)
    if (options.verified !== false) {
      // Check test outbox for verification email
      const outboxRes = await this.request.get(`${this.apiUrl}/api/test/outbox`);
      if (outboxRes.ok()) {
        const outboxData = (await outboxRes.json()) as { outbox: { to: string; text: string }[] };
        const emailItem = outboxData.outbox.find((item) => item.to === email);
        if (emailItem) {
          const match = emailItem.text.match(/token=([a-f0-9]+)/);
          if (match && match[1]) {
            const verifyToken = match[1];
            await this.request.post(`${this.apiUrl}/api/auth/verify-email`, {
              data: { token: verifyToken },
            });
          }
        }
      }

      // Re-login to get updated verified user profile
      const loginRes = await this.request.post(`${this.apiUrl}/api/auth/login`, {
        data: {
          email,
          password,
          turnstileToken: "1x00000000000000000000AA",
        },
      });
      if (loginRes.ok()) {
        const loginData = (await loginRes.json()) as { token: string };
        token = loginData.token;
        const newRefreshToken = extractRefreshToken(loginRes);
        if (newRefreshToken) refreshToken = newRefreshToken;
      }
    }

    if (options.role === "recruiter") {
      await this.request.patch(`${this.apiUrl}/api/me/profile/recruiter`, {
        headers: { Authorization: `Bearer ${token}` },
        data: {
          businessName: options.fullName ? `${options.fullName} Services` : `Enterprise ${id}`,
          contactPhone: phone,
          address: options.location ?? "Paud Road, Kothrud, Pune",
          description: "Verified local employer providing authentic neighborhood opportunities.",
          location: {
            type: "Point",
            coordinates: [73.8077, 18.5074],
          },
        },
      });
    }

    return {
      id: regData.user.id,
      email,
      password,
      fullName,
      role: options.role,
      roles: regData.user.roles || [options.role],
      token,
      refreshToken,
    };
  }

  async setupSeekerProfile(token: string, profile: {
    headline: string;
    skills: string[];
    experienceYears: number;
    expectedPayMin: number;
    shifts?: string[];
    immediateJoiner?: boolean;
  }): Promise<void> {
    const res = await this.request.patch(`${this.apiUrl}/api/me/profile/seeker`, {
      headers: { Authorization: `Bearer ${token}` },
      data: profile,
    });

    if (!res.ok()) {
      const err = await res.text();
      throw new Error(`Failed to update seeker profile: ${res.status()} - ${err}`);
    }
  }

  async createJob(token: string, jobData: {
    title: string;
    category: string;
    company?: string;
    type?: string;
    description: string;
    location: string;
    latitude: number;
    longitude: number;
    pay: { min: number; max: number; period: string; currency: string };
    skills?: string[];
  }): Promise<{ _id: string; title: string }> {
    const res = await this.request.post(`${this.apiUrl}/api/jobs`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        ...jobData,
        company: jobData.company || "Enterprise Services",
        type: jobData.type?.toLowerCase() || "full-time",
      },
    });

    if (!res.ok()) {
      const err = await res.text();
      throw new Error(`Failed to create job: ${res.status()} - ${err}`);
    }

    return (await res.json()) as { _id: string; title: string };
  }

  async applyToJob(token: string, jobId: string, message = "Interested in this role"): Promise<{ applicationId: string; status: string }> {
    const res = await this.request.post(`${this.apiUrl}/api/jobs/${jobId}/apply`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { message },
    });

    if (!res.ok()) {
      const err = await res.text();
      throw new Error(`Failed to apply to job: ${res.status()} - ${err}`);
    }

    const data = (await res.json()) as any;
    return (data.application || data) as { applicationId: string; status: string };
  }

  async tryApplyToJob(token: string, jobId: string, message = "Interested in this role"): Promise<{ status: number; text: string }> {
    const res = await this.request.post(`${this.apiUrl}/api/jobs/${jobId}/apply`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { message },
    });
    return { status: res.status(), text: await res.text() };
  }
}
