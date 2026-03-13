import { test, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { ToolInvocationBadge } from "../ToolInvocationBadge";

afterEach(() => {
  cleanup();
});

// str_replace_editor — create
test("shows 'Creating <path>' for str_replace_editor create command", () => {
  render(
    <ToolInvocationBadge
      toolName="str_replace_editor"
      args={{ command: "create", path: "/App.jsx" }}
      state="result"
      result="ok"
    />
  );
  expect(screen.getByText("Creating /App.jsx")).toBeDefined();
});

// str_replace_editor — str_replace
test("shows 'Editing <path>' for str_replace_editor str_replace command", () => {
  render(
    <ToolInvocationBadge
      toolName="str_replace_editor"
      args={{ command: "str_replace", path: "/App.jsx" }}
      state="result"
      result="ok"
    />
  );
  expect(screen.getByText("Editing /App.jsx")).toBeDefined();
});

// str_replace_editor — insert
test("shows 'Editing <path>' for str_replace_editor insert command", () => {
  render(
    <ToolInvocationBadge
      toolName="str_replace_editor"
      args={{ command: "insert", path: "/components/Card.jsx" }}
      state="result"
      result="ok"
    />
  );
  expect(screen.getByText("Editing /components/Card.jsx")).toBeDefined();
});

// str_replace_editor — view
test("shows 'Viewing <path>' for str_replace_editor view command", () => {
  render(
    <ToolInvocationBadge
      toolName="str_replace_editor"
      args={{ command: "view", path: "/App.jsx" }}
      state="result"
      result="ok"
    />
  );
  expect(screen.getByText("Viewing /App.jsx")).toBeDefined();
});

// str_replace_editor — undo_edit
test("shows 'Reverting <path>' for str_replace_editor undo_edit command", () => {
  render(
    <ToolInvocationBadge
      toolName="str_replace_editor"
      args={{ command: "undo_edit", path: "/App.jsx" }}
      state="result"
      result="ok"
    />
  );
  expect(screen.getByText("Reverting /App.jsx")).toBeDefined();
});

// file_manager — delete
test("shows 'Deleting <path>' for file_manager delete command", () => {
  render(
    <ToolInvocationBadge
      toolName="file_manager"
      args={{ command: "delete", path: "/old.jsx" }}
      state="result"
      result={{ success: true }}
    />
  );
  expect(screen.getByText("Deleting /old.jsx")).toBeDefined();
});

// file_manager — rename
test("shows 'Moving <path> → <new_path>' for file_manager rename command", () => {
  render(
    <ToolInvocationBadge
      toolName="file_manager"
      args={{ command: "rename", path: "/old.jsx", new_path: "/new.jsx" }}
      state="result"
      result={{ success: true }}
    />
  );
  expect(screen.getByText("Moving /old.jsx → /new.jsx")).toBeDefined();
});

// unknown tool — falls back to tool name
test("falls back to the tool name for unknown tools", () => {
  render(
    <ToolInvocationBadge
      toolName="some_unknown_tool"
      args={{}}
      state="result"
      result="ok"
    />
  );
  expect(screen.getByText("some_unknown_tool")).toBeDefined();
});

// in-progress state — no result
test("renders without result when still in progress", () => {
  render(
    <ToolInvocationBadge
      toolName="str_replace_editor"
      args={{ command: "create", path: "/App.jsx" }}
      state="call"
    />
  );
  expect(screen.getByText("Creating /App.jsx")).toBeDefined();
});
