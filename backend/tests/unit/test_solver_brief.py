"""The Solver's section brief, including the LeetCode variants used by the extension."""

from __future__ import annotations

import pytest

from codepilot.services.agents import solver_brief


def test_web_requests_keep_the_demo_main() -> None:
    assert "__main__" in solver_brief("dsa")


def test_leetcode_solution_has_no_demo_or_io() -> None:
    brief = solver_brief("dsa", "leetcode")
    assert "No main function" in brief
    assert "__main__" not in brief


def test_leetcode_hints_never_give_the_solution() -> None:
    brief = solver_brief("explain", "leetcode")
    assert "NOT the solution" in brief
    assert "## Hint 1" in brief


@pytest.mark.parametrize("mode", ["code", "refactor"])
def test_modes_without_a_leetcode_variant_fall_back(mode: str) -> None:
    assert solver_brief(mode, "leetcode") == solver_brief(mode)


def test_unknown_mode_falls_back_to_code() -> None:
    assert solver_brief("nonsense") == solver_brief("code")
