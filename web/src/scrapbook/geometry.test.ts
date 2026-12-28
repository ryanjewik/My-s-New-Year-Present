import { describe, expect, it } from "vitest";
import { type Box, PAGE, frameAround, lineUp, mirrorAll, move, moveAll, photoHeight, pinchAll, scaleBy, stretch, tidyAngle, toDrawing, toPath, transformAll, turnBy } from "./geometry";

const box: Box = { x: 500, y: 500, width: 200, height: 100, rotation: 0 };

describe("moving and resizing", () => {
  it("never lets an item's center leave the page", () => {
    expect(move(box, -9999, 9999)).toMatchObject({ x: 0, y: PAGE.height });
  });

  it("moves several things as one, even against an edge", () => {
    const pair = [{ ...box, x: 100 }, { ...box, x: 300 }];
    expect(moveAll(pair, 50, -20).map(({ x, y }) => [x, y])).toEqual([[150, 480], [350, 480]]);
    expect(moveAll(pair, -500, 0).map(({ x }) => x)).toEqual([0, 200]);
  });

  it("pinches bigger, turns, and follows the fingers", () => {
    const [result] = pinchAll([{ ...box, size: 40 }], box, [{ x: 400, y: 500 }, { x: 600, y: 500 }], [{ x: 550, y: 350 }, { x: 550, y: 750 }]);
    expect(result).toMatchObject({ x: 550, y: 550, width: 400, height: 200, size: 80, rotation: 90 });
  });

  it("resizes and turns a group around its middle, keeping its arrangement", () => {
    const pair = [{ ...box, x: 400, size: 10 }, { ...box, x: 600 }];
    const frame = frameAround(pair);
    expect(frame).toMatchObject({ x: 500, y: 500, width: 400, height: 100 });
    const bigger = transformAll(pair, frame, scaleBy(frame, { x: 700, y: 500 }, { x: 900, y: 500 }), 0);
    expect(bigger.map(({ x, y, width, size }) => [x, y, width, size])).toEqual([[300, 500, 400, 20], [700, 500, 400, undefined]]);
    const turned = transformAll(pair, frame, 1, turnBy(frame, { x: 500, y: 400 }, { x: 598, y: 498 }));
    expect(turned.map((one) => [Math.round(one.x), Math.round(one.y), one.rotation])).toEqual([[500, 400, 90], [500, 600, 90]]);
  });

  it("stops before anything gets too small or huge", () => {
    const small = { ...box, width: 100, height: 100 };
    expect(transformAll([box, small], box, 0.01, 0).map((one) => one.width)).toEqual([100, 50]);
    expect(transformAll([box], box, 99, 0)[0]!.width).toBeCloseTo(PAGE.width * 1.8);
    // Thin lines can still get shorter
    expect(transformAll([{ ...box, height: 10 }], box, 0.5, 0)[0]!.width).toBe(100);
  });

  it("mirrors a group: places swap and tilts lean the other way", () => {
    const pair = [{ ...box, x: 300, rotation: 0 }, { ...box, x: 600, y: 700, rotation: 0 }];
    expect(mirrorAll(pair, "across").map(({ x, y }) => [x, y])).toEqual([[600, 500], [300, 700]]);
    expect(mirrorAll(pair, "down").map(({ x, y }) => [x, y])).toEqual([[300, 700], [600, 500]]);
    const tilted = { ...box, rotation: 30 };
    expect(mirrorAll([tilted], "across")[0]).toMatchObject({ x: 500, y: 500, rotation: -30 });
    expect(mirrorAll(mirrorAll([tilted], "down"), "down")[0]).toEqual(tilted);
  });

  it("lines things up with each other, or as one with the page", () => {
    const pair = [{ ...box, x: 300 }, { ...box, x: 600, width: 400 }];
    expect(lineUp(pair, "left", false).map(({ x }) => x)).toEqual([300, 400]);
    expect(lineUp(pair, "right", false).map(({ x }) => x)).toEqual([700, 600]);
    expect(lineUp(pair, "center", true).map(({ x }) => x)).toEqual([340, 640]);
    expect(lineUp([box], "top", true)[0]).toMatchObject({ x: 500, y: 50 });
    expect(frameAround(lineUp([{ ...box, rotation: 90 }], "left", true))).toMatchObject({ width: expect.closeTo(100), x: expect.closeTo(50) });
  });

  it("stretches one side and leaves the other where it was", () => {
    const wider = stretch(box, "width", { x: 600, y: 500 }, { x: 700, y: 520 });
    expect(wider).toMatchObject({ x: 550, y: 500, width: 300, height: 100 });
    expect(wider.x - wider.width / 2).toBe(box.x - box.width / 2);
    const turned = stretch({ ...box, rotation: 90 }, "width", { x: 500, y: 600 }, { x: 500, y: 650 });
    expect(turned.width).toBeCloseTo(250);
    expect(turned.y).toBeCloseTo(525);
    expect(stretch(box, "height", { x: 500, y: 550 }, { x: 500, y: 100 }).height).toBe(40);
  });

  it("clicks to right angles", () => {
    expect(tidyAngle(91.5)).toBe(90);
    expect(tidyAngle(-2)).toBeCloseTo(0);
    expect(tidyAngle(359)).toBeCloseTo(0);
    expect(tidyAngle(190)).toBe(-170);
  });
});

it("gives photos a frame that fits their shape", () => {
  expect(photoHeight(400, { width: 400, height: 300 }, "plain")).toBe(300);
  expect(photoHeight(400, { width: 400, height: 300 }, "polaroid")).toBeCloseTo(355);
});

describe("drawings", () => {
  it("wraps strokes in a box that fits, keeping their place on the page", () => {
    const drawing = toDrawing([{ color: "red", width: 12, points: [100, 200, 300, 400] }])!;
    expect(drawing).toMatchObject({ x: 200, y: 300, width: 220, height: 220 });
    expect(drawing.content.strokes![0]!.points).toEqual([10, 10, 210, 210]);
    expect(toDrawing([])).toBeNull();
  });

  it("draws a tap as a dot", () => {
    expect(toPath([5, 6])).toBe("M5 6h.01");
    expect(toPath([0, 0, 10, 10, 20, 0])).toBe("M0 0Q10 10 15 5L20 0");
  });
});
