import { expect, test } from "vitest";
import { extractChatGPTConversation, getRoleNodes } from "../src/providers/chatgpt/chatgptExtractor";

test("public lists exclude speaker labels and preserve repeated turns", () => {
  document.body.innerHTML = '<main><ol aria-label="Conversation">' +
    Array.from({ length: 6 }, (_, i) =>
      `<li><h4 aria-label="You said:"></h4><div data-user-message-bubble><p>Again</p></div></li><li><h4 aria-label="ChatGPT said:"></h4><p>Answer ${i}</p></li>`
    ).join("") + "</ol></main>";
  const result = extractChatGPTConversation(document, location);
  expect(result.messages).toHaveLength(12);
  expect(result.messages.map(m => m.plainText)).toEqual(
    Array.from({ length: 12 }, (_, i) => i % 2 ? "Answer " + Math.floor(i / 2) : "Again")
  );
  expect(result.possiblyPartial).toBe(true);
  expect(document.querySelectorAll("h4")).toHaveLength(12);
});

test("nested markers do not duplicate list turns", () => {
  document.body.innerHTML = '<ol aria-label="Conversation"><li><h4>You said:</h4><p data-message-author-role="user">Only once</p></li></ol>';
  expect(getRoleNodes(document)).toEqual([document.querySelector("li")]);
});
