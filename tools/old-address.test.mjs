import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";
import { forwardURL, forwardPage, writeOldAddress } from "./old-address.mjs";

const site = "https://bellummagnum.com/";
const at = (href) => new URL(href);

// The forward page's one inline script, cut out by position rather than a regex.
const inlineScript = (page) => {
  const open = page.indexOf("<script");
  const start = page.indexOf(">", open) + 1;
  return page.slice(start, page.toLowerCase().indexOf("</script", start));
};

test("old links forward to the same page, query and hash on the new address", () => {
  assert.equal(forwardURL(at("https://codymorterud.com/sector-control/"), site), "https://bellummagnum.com/");
  assert.equal(forwardURL(at("https://codymorterud.com/sector-control"), site), "https://bellummagnum.com/");
  assert.equal(
    forwardURL(at("https://codymorterud.com/sector-control/?coop=abc&map=verdun#x"), site),
    "https://bellummagnum.com/?coop=abc&map=verdun#x",
  );
  assert.equal(forwardURL(at("https://codymorterud.com/sector-control/armory/"), site), "https://bellummagnum.com/armory/");
  assert.equal(
    forwardURL(at("https://codymorterud.com/sector-control/index.html?ref=x"), site),
    "https://bellummagnum.com/index.html?ref=x",
  );
  // Never another host, whatever the path holds.
  assert.equal(forwardURL(at("https://codymorterud.com/sector-control//evil.example/"), site), "https://bellummagnum.com/evil.example/");
  assert.equal(forwardURL(at("https://codymorterud.com/elsewhere"), site), "https://bellummagnum.com/");
});

test("the page forwards in the browser and carries the marker the pipeline looks for", async () => {
  const page = forwardPage(site, "Bellum Magnum");
  assert.match(page, /bellum-magnum-forward/);
  assert.match(page, /noindex/);
  const script = inlineScript(page);
  let target;
  const location = Object.assign(at("https://codymorterud.com/sector-control/?coop=room1"), {
    replace: (url) => {
      target = url;
    },
  });
  vm.runInNewContext(script, { location, URL });
  assert.equal(target, "https://bellummagnum.com/?coop=room1");
  const dir = await mkdtemp(join(tmpdir(), "old-address-"));
  await writeOldAddress(dir);
  for (const file of ["index.html", "armory/index.html", "404.html"])
    assert.match(await readFile(join(dir, file), "utf8"), /bellum-magnum-forward/);
});

test("the page hands the game storage over in the hash, unless the link has its own hash", () => {
  const page = forwardPage(site, "Bellum Magnum");
  assert.match(page, /bellum-magnum-carry/);
  const script = inlineScript(page);
  const data = new Map([
    ["sector-control-career", '{"battles":3}'],
    ["elsewhere", "x"],
  ]);
  const localStorage = {
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
  };
  const run = (href) => {
    let target;
    const location = Object.assign(at(href), {
      replace: (url) => {
        target = url;
      },
    });
    vm.runInNewContext(script, { location, URL, localStorage, TextEncoder, btoa });
    return target;
  };
  const carried = run("https://codymorterud.com/sector-control/?map=verdun");
  assert.match(carried, /^https:\/\/bellummagnum\.com\/\?map=verdun#carry=[A-Za-z0-9_-]+$/);
  const json = Buffer.from(carried.split("#carry=")[1], "base64url").toString();
  assert.deepEqual(JSON.parse(json), { "sector-control-career": '{"battles":3}' });
  assert.equal(run("https://codymorterud.com/sector-control/armory/#rifles"), "https://bellummagnum.com/armory/#rifles");
});
