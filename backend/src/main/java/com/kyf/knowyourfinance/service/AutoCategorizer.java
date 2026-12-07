package com.kyf.knowyourfinance.service;

import com.kyf.knowyourfinance.model.TransactionCategory;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Assigns a TransactionCategory to a transaction description using
 * simple keyword matching. This is a deliberate v1: it's rule-based, not
 * AI-based. Milestone docs talk about "AI categorization" as a future
 * feature - this class is the seam where that upgrade plugs in later
 * (swap the body of categorize() for a call to a classification model,
 * keep the same method signature, nothing else in the app has to
 * change).
 *
 * Keyword matching gets a surprisingly large fraction of real
 * transactions right because merchant names are fairly predictable
 * ("UBER", "NETFLIX", "SAFEWAY"...), which is exactly why it's a
 * reasonable place to start rather than reaching for a model on day one.
 */
@Component
public class AutoCategorizer {

    /**
     * The minimum confidence a match needs before we trust it (FR-302).
     * Anything below this is treated the same as "no match at all":
     * fall back to OTHER rather than guess. 0.0 to 1.0 scale, where 1.0
     * would mean total certainty.
     */
    public static final double CONFIDENCE_THRESHOLD = 0.70;

    /**
     * The confidence given to a plain keyword match. This is a simple
     * v1 scoring model to match - a direct, unambiguous keyword hit
     * either happened or it didn't, so there is one score for "matched"
     * and one for "didn't" rather than a sliding scale. A future,
     * smarter categorizer (the "AI" upgrade this class is the seam
     * for - see the class comment) is where a real sliding-scale score
     * per match would come in.
     */
    private static final double MATCH_CONFIDENCE = 0.85;

    /**
     * LinkedHashMap because order matters here: we check keywords in
     * insertion order and return on the first match, so more specific
     * keywords should be listed before more general ones if they could
     * ever overlap.
     */
    private static final Map<String, TransactionCategory> KEYWORD_MAP = new LinkedHashMap<>();

    static {
        // Checked in this order and the first match wins, so a more specific
        // name comes before a general one: "uber eats" (dining) before
        // "uber" (a ride), "amazon prime" (a subscription) before "amazon"
        // (shopping), and a phone company's autopay before the generic
        // "autopay" that marks a card payment.

        KEYWORD_MAP.put("uber eats", TransactionCategory.DINING);

        KEYWORD_MAP.put("amazon prime", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("prime video", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("apple.com/bill", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("youtube premium", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("google *youtube", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("disney plus", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("disneyplus", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("max.com", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("hbo max", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("paramount+", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("peacock", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("audible", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("adobe", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("openai", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("chatgpt", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("icloud", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("crunchyroll", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("netflix", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("spotify", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("hulu", TransactionCategory.SUBSCRIPTIONS);
        KEYWORD_MAP.put("subscription", TransactionCategory.SUBSCRIPTIONS);

        KEYWORD_MAP.put("uber", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("lyft", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("shell", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("gas station", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("transit", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("kwik trip", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("casey's", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("caseys", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("holiday station", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("speedway", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("chevron", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("exxon", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("marathon petro", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("sinclair", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("cenex", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("bp#", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("parking", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("o'reilly", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("autozone", TransactionCategory.TRANSPORTATION);
        KEYWORD_MAP.put("jiffy lube", TransactionCategory.TRANSPORTATION);

        KEYWORD_MAP.put("starbucks", TransactionCategory.DINING);
        KEYWORD_MAP.put("mcdonald", TransactionCategory.DINING);
        KEYWORD_MAP.put("restaurant", TransactionCategory.DINING);
        KEYWORD_MAP.put("cafe", TransactionCategory.DINING);
        KEYWORD_MAP.put("coffee", TransactionCategory.DINING);
        KEYWORD_MAP.put("doordash", TransactionCategory.DINING);
        KEYWORD_MAP.put("grubhub", TransactionCategory.DINING);
        KEYWORD_MAP.put("chipotle", TransactionCategory.DINING);
        KEYWORD_MAP.put("olive garden", TransactionCategory.DINING);
        KEYWORD_MAP.put("pizza", TransactionCategory.DINING);
        KEYWORD_MAP.put("subway", TransactionCategory.DINING);
        KEYWORD_MAP.put("taco bell", TransactionCategory.DINING);
        KEYWORD_MAP.put("wendy's", TransactionCategory.DINING);
        KEYWORD_MAP.put("wendys", TransactionCategory.DINING);
        KEYWORD_MAP.put("burger king", TransactionCategory.DINING);
        KEYWORD_MAP.put("domino's", TransactionCategory.DINING);
        KEYWORD_MAP.put("dominos", TransactionCategory.DINING);
        KEYWORD_MAP.put("papa john", TransactionCategory.DINING);
        KEYWORD_MAP.put("culver's", TransactionCategory.DINING);
        KEYWORD_MAP.put("culvers", TransactionCategory.DINING);
        KEYWORD_MAP.put("dairy queen", TransactionCategory.DINING);
        KEYWORD_MAP.put("kfc", TransactionCategory.DINING);
        KEYWORD_MAP.put("panera", TransactionCategory.DINING);
        KEYWORD_MAP.put("jimmy john", TransactionCategory.DINING);
        KEYWORD_MAP.put("dunkin", TransactionCategory.DINING);
        KEYWORD_MAP.put("chick-fil-a", TransactionCategory.DINING);
        KEYWORD_MAP.put("panda express", TransactionCategory.DINING);
        KEYWORD_MAP.put("arby's", TransactionCategory.DINING);
        KEYWORD_MAP.put("sonic drive", TransactionCategory.DINING);
        KEYWORD_MAP.put("applebee", TransactionCategory.DINING);
        KEYWORD_MAP.put("buffalo wild", TransactionCategory.DINING);

        KEYWORD_MAP.put("walmart", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("safeway", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("grocery", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("kroger", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("aldi", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("whole foods", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("trader joe", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("hy-vee", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("hyvee", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("cub foods", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("costco", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("fareway", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("lidl", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("meijer", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("publix", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("h-e-b", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("food lion", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("wegmans", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("sprouts", TransactionCategory.GROCERIES);
        KEYWORD_MAP.put("piggly", TransactionCategory.GROCERIES);

        KEYWORD_MAP.put("rent", TransactionCategory.RENT_MORTGAGE);
        KEYWORD_MAP.put("mortgage", TransactionCategory.RENT_MORTGAGE);
        KEYWORD_MAP.put("apartment", TransactionCategory.RENT_MORTGAGE);
        KEYWORD_MAP.put("property management", TransactionCategory.RENT_MORTGAGE);

        KEYWORD_MAP.put("electric", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("water bill", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("utility", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("internet", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("gas bill", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("xcel energy", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("energy", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("verizon", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("t-mobile", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("at&t", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("comcast", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("xfinity", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("spectrum", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("mint mobile", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("csc serviceworks", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("cscsw", TransactionCategory.UTILITIES);
        KEYWORD_MAP.put("laundry", TransactionCategory.UTILITIES);

        KEYWORD_MAP.put("amazon", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("amzn", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("target", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("best buy", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("ebay", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("etsy", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("dollar general", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("dollar tree", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("five below", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("home depot", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("lowes", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("lowe's", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("tj maxx", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("marshalls", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("old navy", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("kohl's", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("ikea", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("shein", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("temu", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("macy's", TransactionCategory.SHOPPING);
        KEYWORD_MAP.put("nike", TransactionCategory.SHOPPING);

        KEYWORD_MAP.put("movie", TransactionCategory.ENTERTAINMENT);
        KEYWORD_MAP.put("cinema", TransactionCategory.ENTERTAINMENT);
        KEYWORD_MAP.put("theater", TransactionCategory.ENTERTAINMENT);
        KEYWORD_MAP.put("theatre", TransactionCategory.ENTERTAINMENT);
        KEYWORD_MAP.put("amc ", TransactionCategory.ENTERTAINMENT);
        KEYWORD_MAP.put("regal", TransactionCategory.ENTERTAINMENT);
        KEYWORD_MAP.put("steam", TransactionCategory.ENTERTAINMENT);
        KEYWORD_MAP.put("playstation", TransactionCategory.ENTERTAINMENT);
        KEYWORD_MAP.put("xbox", TransactionCategory.ENTERTAINMENT);
        KEYWORD_MAP.put("nintendo", TransactionCategory.ENTERTAINMENT);
        KEYWORD_MAP.put("ticketmaster", TransactionCategory.ENTERTAINMENT);

        KEYWORD_MAP.put("pharmacy", TransactionCategory.HEALTHCARE);
        KEYWORD_MAP.put("clinic", TransactionCategory.HEALTHCARE);
        KEYWORD_MAP.put("urgent care", TransactionCategory.HEALTHCARE);
        KEYWORD_MAP.put("walgreens", TransactionCategory.HEALTHCARE);
        KEYWORD_MAP.put("cvs", TransactionCategory.HEALTHCARE);
        KEYWORD_MAP.put("dental", TransactionCategory.HEALTHCARE);
        KEYWORD_MAP.put("dentist", TransactionCategory.HEALTHCARE);
        KEYWORD_MAP.put("hospital", TransactionCategory.HEALTHCARE);
        KEYWORD_MAP.put("planet fitness", TransactionCategory.HEALTHCARE);
        KEYWORD_MAP.put("anytime fitness", TransactionCategory.HEALTHCARE);
        KEYWORD_MAP.put("ymca", TransactionCategory.HEALTHCARE);

        KEYWORD_MAP.put("tuition", TransactionCategory.EDUCATION);
        KEYWORD_MAP.put("university", TransactionCategory.EDUCATION);
        KEYWORD_MAP.put("college", TransactionCategory.EDUCATION);
        KEYWORD_MAP.put("bookstore", TransactionCategory.EDUCATION);
        KEYWORD_MAP.put("textbook", TransactionCategory.EDUCATION);
        KEYWORD_MAP.put("chegg", TransactionCategory.EDUCATION);
        KEYWORD_MAP.put("coursera", TransactionCategory.EDUCATION);
        KEYWORD_MAP.put("udemy", TransactionCategory.EDUCATION);

        KEYWORD_MAP.put("airline", TransactionCategory.TRAVEL);
        KEYWORD_MAP.put("air lines", TransactionCategory.TRAVEL);
        KEYWORD_MAP.put("hotel", TransactionCategory.TRAVEL);
        KEYWORD_MAP.put("airbnb", TransactionCategory.TRAVEL);
        KEYWORD_MAP.put("expedia", TransactionCategory.TRAVEL);
        KEYWORD_MAP.put("booking.com", TransactionCategory.TRAVEL);
        KEYWORD_MAP.put("marriott", TransactionCategory.TRAVEL);
        KEYWORD_MAP.put("hilton", TransactionCategory.TRAVEL);
        KEYWORD_MAP.put("amtrak", TransactionCategory.TRAVEL);
        KEYWORD_MAP.put("greyhound", TransactionCategory.TRAVEL);

        KEYWORD_MAP.put("payroll", TransactionCategory.INCOME);
        KEYWORD_MAP.put("direct deposit", TransactionCategory.INCOME);
        KEYWORD_MAP.put("paycheck", TransactionCategory.INCOME);
        KEYWORD_MAP.put("salary", TransactionCategory.INCOME);
        KEYWORD_MAP.put("irs treas", TransactionCategory.INCOME);
        KEYWORD_MAP.put("tax ref", TransactionCategory.INCOME);
        KEYWORD_MAP.put("interest payment", TransactionCategory.INCOME);
        KEYWORD_MAP.put("interest paid", TransactionCategory.INCOME);

        // Money moving between the user's own accounts, including paying a
        // credit card from checking: the card's own purchases are what count.
        KEYWORD_MAP.put("transfer", TransactionCategory.TRANSFER);
        KEYWORD_MAP.put("credit card payment", TransactionCategory.TRANSFER);
        KEYWORD_MAP.put("payment thank you", TransactionCategory.TRANSFER);
        KEYWORD_MAP.put("autopay", TransactionCategory.TRANSFER);
        KEYWORD_MAP.put("e-payment", TransactionCategory.TRANSFER);
        KEYWORD_MAP.put("epayment", TransactionCategory.TRANSFER);
    }


    /**
     * Looks for the first keyword that appears anywhere in the
     * (lowercased) description. Falls back to OTHER when nothing
     * matches - we'd rather show the user a clearly-unsorted bucket
     * than guess wrong and silently miscategorize their spending.
     *
     * This overload exists for callers (and existing tests) that only
     * care about the category itself. Anything that needs to know HOW
     * confident that guess was - the statement import pipeline, in
     * particular - should call categorizeWithConfidence() instead.
     */
    public TransactionCategory categorize(String description) {
        return categorizeWithConfidence(description).getCategory();
    }

    /**
     * Same matching logic as categorize(), but also reports a
     * confidence score alongside the category (FR-301, FR-302). A
     * keyword match scores above the 0.70 threshold; no match scores
     * 0.0 and falls back to OTHER (FR-303) - the two are structurally
     * the same "fallback" case, just arrived at two different ways
     * (an empty/unreadable description vs. a description with no
     * recognizable signal), matching FR-304's edge case.
     */
    public CategorizationResult categorizeWithConfidence(String description) {
        if (description == null || description.isBlank()) {
            return new CategorizationResult(TransactionCategory.OTHER, 0.0);
        }
        String lower = description.toLowerCase(Locale.ROOT);
        for (Map.Entry<String, TransactionCategory> entry : KEYWORD_MAP.entrySet()) {
            if (startsAWord(lower, entry.getKey())) {
                return new CategorizationResult(entry.getValue(), MATCH_CONFIDENCE);
            }
        }
        return new CategorizationResult(TransactionCategory.OTHER, 0.0);
    }

    /**
     * True when the keyword appears at the start of a word, so "rent" matches
     * "RENT PAYMENT" and "RENTAL" but not "CURRENT", and "shell" matches
     * "SHELL OIL" but not "SEASHELL".
     */
    static boolean startsAWord(String text, String keyword) {
        int from = 0;
        while (true) {
            int at = text.indexOf(keyword, from);
            if (at < 0) {
                return false;
            }
            if (at == 0 || !Character.isLetterOrDigit(text.charAt(at - 1))) {
                return true;
            }
            from = at + 1;
        }
    }

    /**
     * A category paired with how confident the categorizer was in it.
     * isLowConfidence() is the one piece of logic callers actually need
     * (FR-303): below CONFIDENCE_THRESHOLD, the transaction should be
     * flagged to the user as an auto-guess rather than a real match.
     */
    public static class CategorizationResult {
        private final TransactionCategory category;
        private final double confidence;

        public CategorizationResult(TransactionCategory category, double confidence) {
            this.category = category;
            this.confidence = confidence;
        }

        public TransactionCategory getCategory() {
            return category;
        }

        public double getConfidence() {
            return confidence;
        }

        public boolean isLowConfidence() {
            return confidence < CONFIDENCE_THRESHOLD;
        }
    }
}
