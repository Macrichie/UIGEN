import { test, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const mockSet = vi.fn();
const mockGet = vi.fn();
vi.mock("next/headers", () => ({
  cookies: vi.fn(() => Promise.resolve({ set: mockSet, get: mockGet })),
}));

const mockSign = vi.fn().mockResolvedValue("mock-jwt-token");
const mockJwtVerify = vi.fn();
const mockBuilder = {
  setProtectedHeader: vi.fn().mockReturnThis(),
  setExpirationTime: vi.fn().mockReturnThis(),
  setIssuedAt: vi.fn().mockReturnThis(),
  sign: mockSign,
};
vi.mock("jose", () => ({
  SignJWT: vi.fn(() => mockBuilder),
  jwtVerify: mockJwtVerify,
}));

// Import after mocks are set up
const { createSession, getSession } = await import("@/lib/auth");

beforeEach(() => {
  vi.clearAllMocks();
  mockSign.mockResolvedValue("mock-jwt-token");
});

test("sets cookie with correct name and JWT value", async () => {
  await createSession("user-1", "user@example.com");

  expect(mockSet).toHaveBeenCalledOnce();
  const [name, value] = mockSet.mock.calls[0];
  expect(name).toBe("auth-token");
  expect(value).toBe("mock-jwt-token");
});

test("sets cookie as httpOnly", async () => {
  await createSession("user-1", "user@example.com");

  const options = mockSet.mock.calls[0][2];
  expect(options.httpOnly).toBe(true);
});

test("sets cookie sameSite to lax", async () => {
  await createSession("user-1", "user@example.com");

  const options = mockSet.mock.calls[0][2];
  expect(options.sameSite).toBe("lax");
});

test("sets cookie path to /", async () => {
  await createSession("user-1", "user@example.com");

  const options = mockSet.mock.calls[0][2];
  expect(options.path).toBe("/");
});

test("sets cookie expiry approximately 7 days from now", async () => {
  const before = Date.now();
  await createSession("user-1", "user@example.com");
  const after = Date.now();

  const options = mockSet.mock.calls[0][2];
  const expires: Date = options.expires;
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  expect(expires.getTime()).toBeGreaterThanOrEqual(before + sevenDaysMs - 1000);
  expect(expires.getTime()).toBeLessThanOrEqual(after + sevenDaysMs + 1000);
});

test("sets cookie secure in production", async () => {
  const original = process.env.NODE_ENV;
  vi.stubEnv("NODE_ENV", "production");

  await createSession("user-1", "user@example.com");

  const options = mockSet.mock.calls[0][2];
  expect(options.secure).toBe(true);

  vi.unstubAllEnvs();
});

test("does not set cookie secure outside production", async () => {
  vi.stubEnv("NODE_ENV", "test");

  await createSession("user-1", "user@example.com");

  const options = mockSet.mock.calls[0][2];
  expect(options.secure).toBe(false);

  vi.unstubAllEnvs();
});

test("signs JWT with the correct session payload", async () => {
  const { SignJWT } = await import("jose");

  await createSession("user-42", "hello@example.com");

  expect(SignJWT).toHaveBeenCalledOnce();
  const payload = (SignJWT as ReturnType<typeof vi.fn>).mock.calls[0][0];
  expect(payload.userId).toBe("user-42");
  expect(payload.email).toBe("hello@example.com");
  expect(payload.expiresAt).toBeInstanceOf(Date);
});

// getSession

test("getSession returns null when no auth-token cookie is present", async () => {
  mockGet.mockReturnValue(undefined);

  const session = await getSession();

  expect(session).toBeNull();
});

test("getSession returns the session payload for a valid token", async () => {
  const expectedPayload = {
    userId: "user-1",
    email: "user@example.com",
    expiresAt: new Date(),
  };
  mockGet.mockReturnValue({ value: "valid-token" });
  mockJwtVerify.mockResolvedValue({ payload: expectedPayload });

  const session = await getSession();

  expect(session).toEqual(expectedPayload);
});

test("getSession passes the token to jwtVerify", async () => {
  mockGet.mockReturnValue({ value: "some-token" });
  mockJwtVerify.mockResolvedValue({ payload: { userId: "u", email: "e", expiresAt: new Date() } });

  await getSession();

  expect(mockJwtVerify).toHaveBeenCalledOnce();
  expect(mockJwtVerify.mock.calls[0][0]).toBe("some-token");
});

test("getSession returns null when the token is invalid", async () => {
  mockGet.mockReturnValue({ value: "bad-token" });
  mockJwtVerify.mockRejectedValue(new Error("Invalid token"));

  const session = await getSession();

  expect(session).toBeNull();
});

test("getSession returns null when the token is expired", async () => {
  mockGet.mockReturnValue({ value: "expired-token" });
  mockJwtVerify.mockRejectedValue(new Error("JWTExpired: JWT expired"));

  const session = await getSession();

  expect(session).toBeNull();
});
