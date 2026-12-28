import { expect, it } from "vitest";
import { cameraTime, fit } from "./images";

it("reads the camera's time without shifting it", () => {
  expect(cameraTime("2026:10:17 10:38:40")).toBe("2026-10-17T10:38:40");
  expect(cameraTime("0000:00:00 00:00:00")).toBeNull();
  expect(cameraTime(undefined)).toBeNull();
});

it("fits photos to a limit without enlarging or squashing them", () => {
  expect(fit(6240, 4160, 2048)).toEqual({ width: 2048, height: 1365 });
  expect(fit(3000, 4000, 400)).toEqual({ width: 300, height: 400 });
  expect(fit(300, 200, 2048)).toEqual({ width: 300, height: 200 });
});
