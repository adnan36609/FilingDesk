import { describe, expect, it } from "vitest";
import {
    buildConversationalResponse,
    classifyConversational,
    normalizeConversationalText,
} from "@/lib/greetings";

describe("normalizeConversationalText", () => {
    it("lowercases, strips punctuation, and collapses whitespace", () => {
        expect(normalizeConversationalText("  Hello,   THERE! ")).toBe("hello there");
        expect(normalizeConversationalText("thank you.")).toBe("thank you");
    });
});

describe("classifyConversational", () => {
    it.each(["hello", "Hi!", "hey there", "good morning", "Hello there."])(
        "classifies %j as greeting",
        (input) => {
            expect(classifyConversational(input)).toBe("greeting");
        }
    );

    it.each(["thanks", "Thank you.", "thankyou", "thank you so much!"])(
        "classifies %j as thanks",
        (input) => {
            expect(classifyConversational(input)).toBe("thanks");
        }
    );

    it.each(["sounds good", "Sounds great!", "ok", "got it", "perfect", "👋 hello"])(
        "classifies %j as ack/greeting small talk",
        (input) => {
            expect(classifyConversational(input)).not.toBeNull();
        }
    );

    it.each(["sounds good", "ok", "got it"])(
        "classifies %j as ack",
        (input) => {
            expect(classifyConversational(input)).toBe("ack");
        }
    );

    it.each([
        "What is Apple's revenue?",
        "hello, what is Apple's Q4 revenue?",
        "thanks, but what about NVIDIA margins?",
        "",
        "   ",
    ])("returns null for substantive or empty input %j", (input) => {
        expect(classifyConversational(input)).toBeNull();
    });
});

describe("buildConversationalResponse", () => {
    it("explains how to query the indexed 10-K filings for both kinds", () => {
        expect(buildConversationalResponse("greeting")).toContain("Form 10-K");
        expect(buildConversationalResponse("thanks")).toContain("Form 10-K");
        expect(buildConversationalResponse("ack")).toContain("Form 10-K");
    });
});
