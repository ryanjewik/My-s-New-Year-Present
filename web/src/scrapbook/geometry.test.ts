import { describe, expect, it } from "vitest";
import { type Box, PAGE, dragHandle, move, moveAll, photoHeight, pinch, stretch, tidyAngle, toDrawing, toPath } from "./geometry";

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
    const result = pinch({ ...box, size: 40 }, [{ x: 400, y: 500 }, { x: 600, y: 500 }], [{ x: 550, y: 350 }, { x: 550, y: 750 }]);
    expect(result).toMatchObject({ x: 550, y: 550, width: 400, height: 200, size: 80, rotation: 90 });
  });

  it("resizes from the corner around the center", () => {
    expect(dragHandle(box, { x: 600, y: 550 }, { x: 700, y: 600 })).toMatchObject({ x: 500, y: 500, width: 400, height: 200, rotation: 0 });
  });

  it("stops before anything gets too small or huge", () => {
    expect(dragHandle(box, { x: 600, y: 550 }, { x: 501, y: 500 }).height).toBeCloseTo(50);
    expect(dragHandle(box, { x: 501, y: 500 }, { x: 1080, y: 500 }).width).toBeCloseTo(PAGE.width * 1.6);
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
