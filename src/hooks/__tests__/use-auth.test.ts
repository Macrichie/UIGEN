import { renderHook, act } from "@testing-library/react";
import { describe, test, expect, vi, beforeEach } from "vitest";

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const mockSignInAction = vi.fn();
const mockSignUpAction = vi.fn();
vi.mock("@/actions", () => ({
  signIn: (...args: unknown[]) => mockSignInAction(...args),
  signUp: (...args: unknown[]) => mockSignUpAction(...args),
}));

const mockGetAnonWorkData = vi.fn();
const mockClearAnonWork = vi.fn();
vi.mock("@/lib/anon-work-tracker", () => ({
  getAnonWorkData: () => mockGetAnonWorkData(),
  clearAnonWork: () => mockClearAnonWork(),
}));

const mockGetProjects = vi.fn();
vi.mock("@/actions/get-projects", () => ({
  getProjects: () => mockGetProjects(),
}));

const mockCreateProject = vi.fn();
vi.mock("@/actions/create-project", () => ({
  createProject: (...args: unknown[]) => mockCreateProject(...args),
}));

const { useAuth } = await import("@/hooks/use-auth");

beforeEach(() => {
  vi.clearAllMocks();
  mockGetAnonWorkData.mockReturnValue(null);
  mockGetProjects.mockResolvedValue([]);
  mockCreateProject.mockResolvedValue({ id: "new-project-id" });
});

describe("useAuth — initial state", () => {
  test("isLoading starts as false", () => {
    const { result } = renderHook(() => useAuth());
    expect(result.current.isLoading).toBe(false);
  });

  test("exposes signIn, signUp, and isLoading", () => {
    const { result } = renderHook(() => useAuth());
    expect(typeof result.current.signIn).toBe("function");
    expect(typeof result.current.signUp).toBe("function");
    expect(typeof result.current.isLoading).toBe("boolean");
  });
});

describe("signIn", () => {
  test("calls signInAction with email and password", async () => {
    mockSignInAction.mockResolvedValue({ success: true });
    mockGetProjects.mockResolvedValue([{ id: "p1" }]);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("user@example.com", "password123"));

    expect(mockSignInAction).toHaveBeenCalledWith("user@example.com", "password123");
  });

  test("returns the result from signInAction", async () => {
    const authResult = { success: false, error: "Invalid credentials" };
    mockSignInAction.mockResolvedValue(authResult);

    const { result } = renderHook(() => useAuth());
    let returned;
    await act(async () => {
      returned = await result.current.signIn("user@example.com", "wrong");
    });

    expect(returned).toEqual(authResult);
  });

  test("sets isLoading to true during sign-in and false after", async () => {
    let resolveSignIn!: (v: unknown) => void;
    mockSignInAction.mockReturnValue(new Promise((r) => (resolveSignIn = r)));
    mockGetProjects.mockResolvedValue([]);

    const { result } = renderHook(() => useAuth());

    let signInPromise!: Promise<unknown>;
    act(() => {
      signInPromise = result.current.signIn("user@example.com", "pass");
    });

    expect(result.current.isLoading).toBe(true);

    await act(async () => {
      resolveSignIn({ success: false, error: "err" });
      await signInPromise;
    });

    expect(result.current.isLoading).toBe(false);
  });

  test("resets isLoading to false even when signInAction throws", async () => {
    mockSignInAction.mockRejectedValue(new Error("network error"));

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      try {
        await result.current.signIn("user@example.com", "pass");
      } catch {
        // expected
      }
    });

    expect(result.current.isLoading).toBe(false);
  });

  test("does not call handlePostSignIn on failed sign-in", async () => {
    mockSignInAction.mockResolvedValue({ success: false, error: "Invalid credentials" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("user@example.com", "wrong"));

    expect(mockPush).not.toHaveBeenCalled();
    expect(mockGetProjects).not.toHaveBeenCalled();
  });
});

describe("signUp", () => {
  test("calls signUpAction with email and password", async () => {
    mockSignUpAction.mockResolvedValue({ success: true });
    mockGetProjects.mockResolvedValue([{ id: "p1" }]);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signUp("new@example.com", "securepass"));

    expect(mockSignUpAction).toHaveBeenCalledWith("new@example.com", "securepass");
  });

  test("returns the result from signUpAction", async () => {
    const authResult = { success: false, error: "Email already registered" };
    mockSignUpAction.mockResolvedValue(authResult);

    const { result } = renderHook(() => useAuth());
    let returned;
    await act(async () => {
      returned = await result.current.signUp("existing@example.com", "pass1234");
    });

    expect(returned).toEqual(authResult);
  });

  test("sets isLoading to true during sign-up and false after", async () => {
    let resolveSignUp!: (v: unknown) => void;
    mockSignUpAction.mockReturnValue(new Promise((r) => (resolveSignUp = r)));

    const { result } = renderHook(() => useAuth());

    let signUpPromise!: Promise<unknown>;
    act(() => {
      signUpPromise = result.current.signUp("new@example.com", "pass");
    });

    expect(result.current.isLoading).toBe(true);

    await act(async () => {
      resolveSignUp({ success: false });
      await signUpPromise;
    });

    expect(result.current.isLoading).toBe(false);
  });

  test("resets isLoading to false even when signUpAction throws", async () => {
    mockSignUpAction.mockRejectedValue(new Error("server error"));

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      try {
        await result.current.signUp("user@example.com", "pass");
      } catch {
        // expected
      }
    });

    expect(result.current.isLoading).toBe(false);
  });

  test("does not call handlePostSignIn on failed sign-up", async () => {
    mockSignUpAction.mockResolvedValue({ success: false, error: "Email already registered" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signUp("existing@example.com", "pass1234"));

    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe("handlePostSignIn — anonymous work migration", () => {
  test("creates a project from anon work and redirects to it", async () => {
    mockSignInAction.mockResolvedValue({ success: true });
    mockGetAnonWorkData.mockReturnValue({
      messages: [{ role: "user", content: "hello" }],
      fileSystemData: { "/App.jsx": "code" },
    });
    mockCreateProject.mockResolvedValue({ id: "migrated-project" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("user@example.com", "pass"));

    expect(mockCreateProject).toHaveBeenCalledWith({
      name: expect.stringMatching(/^Design from /),
      messages: [{ role: "user", content: "hello" }],
      data: { "/App.jsx": "code" },
    });
    expect(mockClearAnonWork).toHaveBeenCalledOnce();
    expect(mockPush).toHaveBeenCalledWith("/migrated-project");
  });

  test("does not fetch existing projects when anon work is present", async () => {
    mockSignInAction.mockResolvedValue({ success: true });
    mockGetAnonWorkData.mockReturnValue({
      messages: [{ role: "user", content: "hi" }],
      fileSystemData: {},
    });
    mockCreateProject.mockResolvedValue({ id: "anon-proj" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("user@example.com", "pass"));

    expect(mockGetProjects).not.toHaveBeenCalled();
  });

  test("ignores anon work with empty messages array", async () => {
    mockSignInAction.mockResolvedValue({ success: true });
    mockGetAnonWorkData.mockReturnValue({ messages: [], fileSystemData: {} });
    mockGetProjects.mockResolvedValue([{ id: "existing-proj" }]);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("user@example.com", "pass"));

    expect(mockCreateProject).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: expect.stringMatching(/^Design from /) })
    );
    expect(mockPush).toHaveBeenCalledWith("/existing-proj");
  });

  test("ignores null anon work", async () => {
    mockSignInAction.mockResolvedValue({ success: true });
    mockGetAnonWorkData.mockReturnValue(null);
    mockGetProjects.mockResolvedValue([{ id: "existing-proj" }]);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("user@example.com", "pass"));

    expect(mockPush).toHaveBeenCalledWith("/existing-proj");
  });
});

describe("handlePostSignIn — existing projects", () => {
  test("redirects to the most recent project when no anon work", async () => {
    mockSignInAction.mockResolvedValue({ success: true });
    mockGetProjects.mockResolvedValue([
      { id: "recent-proj" },
      { id: "older-proj" },
    ]);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("user@example.com", "pass"));

    expect(mockPush).toHaveBeenCalledWith("/recent-proj");
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  test("does not create a new project when existing projects exist", async () => {
    mockSignInAction.mockResolvedValue({ success: true });
    mockGetProjects.mockResolvedValue([{ id: "existing-proj" }]);

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("user@example.com", "pass"));

    expect(mockCreateProject).not.toHaveBeenCalled();
  });
});

describe("handlePostSignIn — new user with no projects", () => {
  test("creates a new project and redirects to it", async () => {
    mockSignInAction.mockResolvedValue({ success: true });
    mockGetProjects.mockResolvedValue([]);
    mockCreateProject.mockResolvedValue({ id: "brand-new-proj" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("user@example.com", "pass"));

    expect(mockCreateProject).toHaveBeenCalledWith({
      name: expect.stringMatching(/^New Design #\d+$/),
      messages: [],
      data: {},
    });
    expect(mockPush).toHaveBeenCalledWith("/brand-new-proj");
  });

  test("new project name contains a random numeric suffix", async () => {
    mockSignInAction.mockResolvedValue({ success: true });
    mockGetProjects.mockResolvedValue([]);
    mockCreateProject.mockResolvedValue({ id: "proj-1" });

    const { result } = renderHook(() => useAuth());
    await act(() => result.current.signIn("user@example.com", "pass"));

    const [call] = mockCreateProject.mock.calls;
    expect(call[0].name).toMatch(/^New Design #\d+$/);
  });
});
