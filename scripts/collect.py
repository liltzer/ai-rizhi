"""GitHub Actions collector: only public news/state enters the published JSON."""

import json
import os
import tempfile
from pathlib import Path
from core import Store, Updater, stamp, FeedFetcher, is_tool_update
from review import Gate, deduplicate, keep_prior, link, references
from translation import translation_status

ROOT = Path(__file__).resolve().parents[1]
LIBRARY = ROOT / "site/library.json"


class NewsFeed(FeedFetcher):
    def __init__(self, gate):
        super().__init__()
        self.gate = gate

    def fetch(self, source):
        rows = super().fetch(source)
        if source.get("channel") == "tool-update":
            return rows
        return self.gate.select(rows, source["name"], source["url"], source.get("type") == "official")


def main():
    previous = (
        json.loads(LIBRARY.read_text())
        if LIBRARY.exists()
        else {"format": "ai-rizhi-independent", "version": 2, "articles": []}
    )
    with tempfile.TemporaryDirectory() as temp:
        gate = Gate([a for a in previous["articles"] if not is_tool_update(a)], references())
        # Only previously admitted stories, old archival records and release logs may bypass the queue.
        stored = [a for a in previous["articles"] if is_tool_update(a) or keep_prior(a)]
        store = Store(Path(temp) / "news.sqlite3")
        store.import_backup({**previous, "articles": stored})
        oldstatus = previous.get("status", {})
        for field, key in [
            ("lastCheckedAt", "lastCheckedAt"),
            ("lastSuccessfulAt", "lastSuccessfulAt"),
            ("lastContentAt", "lastContentAt"),
            ("sources", "sourceHealth"),
        ]:
            if oldstatus.get(field) is not None:
                store.set(key, oldstatus[field])
        updater = Updater(store, json.loads((ROOT / "sources.json").read_text()), NewsFeed(gate))
        updater.lock.acquire()
        try:
            result = updater.run()
        finally:
            updater.lock.release()
        status = updater.status()
        status.update(
            running=False, intervalMinutes=30, hosting="github-pages", collectionMode="scheduled-workflow"
        )
        data = {**store.export(), "status": status}
        data["articles"] = list(deduplicate(a for a in data["articles"] if link(a) not in gate.blocked))
        data["articles"].sort(key=lambda a: (a["eventDate"], a.get("publishedAt", ""), a["id"]), reverse=True)
        status["articles"] = len(data["articles"])
        status["latestArticleDate"] = max(
            (a["eventDate"] for a in data["articles"] if not is_tool_update(a)), default=None
        )
        status["review"] = gate.stats
        status["translation"] = {**oldstatus.get("translation", {}), **translation_status(data["articles"])}
        status["translation"]["state"] = (
            "ready"
            if not status["translation"]["pending"]
            else (
                "unavailable" if oldstatus.get("translation", {}).get("state") == "unavailable" else "partial"
            )
        )
        target = LIBRARY.with_suffix(".tmp")
        target.write_text(json.dumps(data, ensure_ascii=False, indent=2))
        target.replace(LIBRARY)
        report = f"新闻检查：{result['status']}，新增 {result['added']} 条，来源 {result['sourcesOk']}/{result['sourcesTotal']} 成功。"
        print(report)
        if os.environ.get("GITHUB_STEP_SUMMARY"):
            with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as f:
                f.write("## AI日知采集结果\n\n" + report + "\n\n检查时间：" + stamp() + "\n\n")
                for source in status["sources"]:
                    f.write(
                        "- "
                        + source["name"]
                        + "："
                        + ("成功" if source["ok"] else source.get("error", "失败"))
                        + "\n"
                    )
        # Persist failure status and publish it first; workflow explicitly fails after publishing.
        if os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a") as f:
                f.write("collection_failed=" + str(result["status"] == "failed").lower() + "\n")
    return result


if __name__ == "__main__":
    main()
