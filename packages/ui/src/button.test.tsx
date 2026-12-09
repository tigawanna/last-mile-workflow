import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { Button } from "./button";

describe("Button", () => {
  it("renders its children and optional class name", () => {
    const html = renderToStaticMarkup(
      <Button appName="review" className="extra">
        Save
      </Button>,
    );

    expect(html).toContain("Save");
    expect(html).toContain('class="extra"');
  });
});
