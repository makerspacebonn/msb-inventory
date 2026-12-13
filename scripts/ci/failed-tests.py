"""Writes the failed tests of a JUnit report as Markdown, for a CI run's
summary (OPS-008). Without a report it says so instead of failing."""

import sys
import xml.etree.ElementTree as ET


def main(path: str) -> None:
    try:
        root = ET.parse(path).getroot()
    except (OSError, ET.ParseError):
        print(f"## E2E tests\n\nNo test report ({path}): the tests didn't run to the end.")
        return
    failed = [
        (case.get("classname", ""), case.get("name", ""), problem.get("message", ""))
        for case in root.iter("testcase")
        for problem in [case.find("failure"), case.find("error")]
        if problem is not None
    ]
    if not failed:
        print("## E2E tests\n\nNo failed tests in the report.")
        return
    print(f"## E2E tests: {len(failed)} failed\n")
    for file, name, message in failed:
        first_line = message.strip().splitlines()[0] if message.strip() else ""
        print(f"- `{file}` › {name}" + (f": {first_line}" if first_line else ""))


if __name__ == "__main__":
    main(sys.argv[1])
