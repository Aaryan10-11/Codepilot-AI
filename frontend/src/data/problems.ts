export type Difficulty = "Easy" | "Medium" | "Hard";

export interface Problem {
  id: string;
  title: string;
  difficulty: Difficulty;
  topics: string[];
  statement: string;
  examples: Array<{ input: string; output: string; note?: string }>;
  constraints: string[];
  /** Python starter: the function to implement plus a tiny self-check harness. */
  starter: string;
}

export const PROBLEMS: Problem[] = [
  {
    id: "two-sum",
    title: "Two Sum",
    difficulty: "Easy",
    topics: ["Array", "Hash map"],
    statement:
      "Given an array of integers `nums` and an integer `target`, return the indices of the two numbers that add up to `target`. Each input has exactly one solution, and you may not use the same element twice.",
    examples: [
      { input: "nums = [2, 7, 11, 15], target = 9", output: "[0, 1]" },
      { input: "nums = [3, 2, 4], target = 6", output: "[1, 2]" },
    ],
    constraints: ["2 ≤ len(nums) ≤ 10⁴", "-10⁹ ≤ nums[i] ≤ 10⁹", "Exactly one valid answer exists"],
    starter: `def two_sum(nums: list[int], target: int) -> list[int]:
    # Write your solution here
    pass


if __name__ == "__main__":
    cases = [(([2, 7, 11, 15], 9), [0, 1]), (([3, 2, 4], 6), [1, 2]), (([3, 3], 6), [0, 1])]
    for (nums, target), expected in cases:
        got = two_sum(nums, target)
        print("PASS" if got == expected else "FAIL", nums, target, "->", got)
`,
  },
  {
    id: "valid-parentheses",
    title: "Valid Parentheses",
    difficulty: "Easy",
    topics: ["Stack", "String"],
    statement:
      "Given a string `s` containing only the characters `()[]{}`, decide whether it is valid: every open bracket is closed by the same type of bracket, in the correct order.",
    examples: [
      { input: 's = "()[]{}"', output: "True" },
      { input: 's = "(]"', output: "False" },
      { input: 's = "([])"', output: "True" },
    ],
    constraints: ["1 ≤ len(s) ≤ 10⁴", "s contains only ()[]{}"],
    starter: `def is_valid(s: str) -> bool:
    # Write your solution here
    pass


if __name__ == "__main__":
    for s, expected in [("()[]{}", True), ("(]", False), ("([])", True), ("(", False), ("", True)]:
        got = is_valid(s)
        print("PASS" if got == expected else "FAIL", repr(s), "->", got)
`,
  },
  {
    id: "lru-cache",
    title: "LRU Cache",
    difficulty: "Medium",
    topics: ["Design", "Hash map", "Linked list"],
    statement:
      "Design a data structure that follows the Least Recently Used (LRU) eviction policy. Implement `LRUCache(capacity)`, `get(key)` which returns the value or -1, and `put(key, value)` which inserts or updates and evicts the least recently used key when over capacity. Both operations must run in O(1) average time.",
    examples: [
      {
        input: "put(1,1), put(2,2), get(1), put(3,3), get(2), put(4,4), get(1), get(3), get(4)",
        output: "1, -1, -1, 3, 4",
        note: "capacity = 2",
      },
    ],
    constraints: ["1 ≤ capacity ≤ 3000", "0 ≤ key ≤ 10⁴", "At most 2 × 10⁵ calls"],
    starter: `class LRUCache:
    def __init__(self, capacity: int) -> None:
        pass

    def get(self, key: int) -> int:
        pass

    def put(self, key: int, value: int) -> None:
        pass


if __name__ == "__main__":
    c = LRUCache(2)
    c.put(1, 1); c.put(2, 2)
    out = [c.get(1)]
    c.put(3, 3); out.append(c.get(2))
    c.put(4, 4); out += [c.get(1), c.get(3), c.get(4)]
    print("PASS" if out == [1, -1, -1, 3, 4] else "FAIL", out)
`,
  },
  {
    id: "longest-substring",
    title: "Longest Substring Without Repeating Characters",
    difficulty: "Medium",
    topics: ["Sliding window", "Hash map"],
    statement: "Given a string `s`, return the length of the longest substring that contains no repeated characters.",
    examples: [
      { input: 's = "abcabcbb"', output: "3", note: '"abc"' },
      { input: 's = "bbbbb"', output: "1" },
      { input: 's = "pwwkew"', output: "3", note: '"wke"' },
    ],
    constraints: ["0 ≤ len(s) ≤ 5 × 10⁴", "s consists of letters, digits, symbols and spaces"],
    starter: `def length_of_longest_substring(s: str) -> int:
    # Write your solution here
    pass


if __name__ == "__main__":
    for s, expected in [("abcabcbb", 3), ("bbbbb", 1), ("pwwkew", 3), ("", 0), ("dvdf", 3)]:
        got = length_of_longest_substring(s)
        print("PASS" if got == expected else "FAIL", repr(s), "->", got)
`,
  },
  {
    id: "number-of-islands",
    title: "Number of Islands",
    difficulty: "Medium",
    topics: ["Graph", "BFS", "DFS"],
    statement:
      "Given an `m × n` grid of `'1'` (land) and `'0'` (water), return the number of islands. An island is land connected horizontally or vertically and surrounded by water.",
    examples: [{ input: 'grid = ["11000","11000","00100","00011"]', output: "3" }],
    constraints: ["1 ≤ m, n ≤ 300", "grid[i][j] is '0' or '1'"],
    starter: `def num_islands(grid: list[list[str]]) -> int:
    # Write your solution here
    pass


if __name__ == "__main__":
    grid = [list(r) for r in ["11000", "11000", "00100", "00011"]]
    got = num_islands(grid)
    print("PASS" if got == 3 else "FAIL", got)
`,
  },
  {
    id: "merge-k-lists",
    title: "Merge k Sorted Lists",
    difficulty: "Hard",
    topics: ["Heap", "Divide and conquer"],
    statement: "You are given `k` sorted lists of integers. Merge them into one sorted list and return it. Aim for O(N log k) time, where N is the total number of elements.",
    examples: [{ input: "lists = [[1,4,5],[1,3,4],[2,6]]", output: "[1,1,2,3,4,4,5,6]" }],
    constraints: ["0 ≤ k ≤ 10⁴", "0 ≤ len(lists[i]) ≤ 500", "Each list is sorted ascending"],
    starter: `def merge_k_lists(lists: list[list[int]]) -> list[int]:
    # Write your solution here
    pass


if __name__ == "__main__":
    got = merge_k_lists([[1, 4, 5], [1, 3, 4], [2, 6]])
    print("PASS" if got == [1, 1, 2, 3, 4, 4, 5, 6] else "FAIL", got)
    print("PASS" if merge_k_lists([]) == [] else "FAIL", "empty input")
`,
  },
  {
    id: "trapping-rain-water",
    title: "Trapping Rain Water",
    difficulty: "Hard",
    topics: ["Two pointers", "Array"],
    statement: "Given `n` non-negative integers representing an elevation map where each bar has width 1, compute how much water it can trap after raining.",
    examples: [
      { input: "height = [0,1,0,2,1,0,1,3,2,1,2,1]", output: "6" },
      { input: "height = [4,2,0,3,2,5]", output: "9" },
    ],
    constraints: ["1 ≤ n ≤ 2 × 10⁴", "0 ≤ height[i] ≤ 10⁵"],
    starter: `def trap(height: list[int]) -> int:
    # Write your solution here
    pass


if __name__ == "__main__":
    for h, expected in [([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1], 6), ([4, 2, 0, 3, 2, 5], 9)]:
        got = trap(h)
        print("PASS" if got == expected else "FAIL", h, "->", got)
`,
  },
];
