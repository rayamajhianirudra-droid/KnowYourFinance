package com.kyf.knowyourfinance.service;

import com.kyf.knowyourfinance.model.TransactionCategory;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Tests the keyword-matching categorizer. Cheap and fast like
 * RedactionUtilTest - no Spring context needed, @Component is only
 * relevant when Spring is wiring this into another class, not when we
 * construct it directly with `new` in a test.
 */
class AutoCategorizerTest {

    private final AutoCategorizer categorizer = new AutoCategorizer();

    @Test
    void matchesKnownMerchantKeywords() {
        assertEquals(TransactionCategory.DINING, categorizer.categorize("STARBUCKS #4521"));
        assertEquals(TransactionCategory.TRANSPORTATION, categorizer.categorize("UBER TRIP 4A2B"));
        assertEquals(TransactionCategory.SUBSCRIPTIONS, categorizer.categorize("NETFLIX.COM"));
        assertEquals(TransactionCategory.GROCERIES, categorizer.categorize("WALMART GROCERY"));
    }

    @Test
    void recognizesDeliveryAndCommonFoodMerchants() {
        assertEquals(TransactionCategory.DINING, categorizer.categorize("DOORDASH ORDER"));
        assertEquals(TransactionCategory.DINING, categorizer.categorize("OLIVE GARDEN"));
        assertEquals(TransactionCategory.GROCERIES, categorizer.categorize("WHOLE FOODS MARKET"));
        assertEquals(TransactionCategory.UTILITIES, categorizer.categorize("WATER AND GAS BILL"));
    }

    @Test
    void isCaseInsensitive() {
        assertEquals(TransactionCategory.DINING, categorizer.categorize("starbucks #4521"));
    }

    @Test
    void fallsBackToOtherWhenNothingMatches() {
        assertEquals(TransactionCategory.OTHER, categorizer.categorize("XZQ MERCHANT 991"));
    }

    @Test
    void fallsBackToOtherForBlankOrNullDescription() {
        assertEquals(TransactionCategory.OTHER, categorizer.categorize(""));
        assertEquals(TransactionCategory.OTHER, categorizer.categorize(null));
    }

    @Test
    void recognizesIncomeKeywords() {
        assertEquals(TransactionCategory.INCOME, categorizer.categorize("PAYROLL DEPOSIT"));
        assertEquals(TransactionCategory.INCOME, categorizer.categorize("DIRECT DEPOSIT ACME CORP"));
    }

    @Test
    void movingMoneyBetweenYourOwnAccountsIsATransfer() {
        assertEquals(TransactionCategory.TRANSFER, categorizer.categorize("ONLINE TRANSFER TO SAVINGS"));
        assertEquals(TransactionCategory.TRANSFER, categorizer.categorize("CREDIT CARD PAYMENT CHASE"));
        assertEquals(TransactionCategory.TRANSFER, categorizer.categorize("PAYMENT THANK YOU"));
    }

    @Test
    void aKeywordMatchMeetsTheConfidenceThreshold() {
        AutoCategorizer.CategorizationResult result =
                categorizer.categorizeWithConfidence("NETFLIX.COM");

        assertEquals(TransactionCategory.SUBSCRIPTIONS, result.getCategory());
        assertTrue(result.getConfidence() >= AutoCategorizer.CONFIDENCE_THRESHOLD);
        assertFalse(result.isLowConfidence());
    }

    @Test
    void noMatchFallsBelowTheConfidenceThresholdAndIsFlaggedLowConfidence() {
        AutoCategorizer.CategorizationResult result =
                categorizer.categorizeWithConfidence("XZQ MERCHANT 991");

        assertEquals(TransactionCategory.OTHER, result.getCategory());
        assertTrue(result.getConfidence() < AutoCategorizer.CONFIDENCE_THRESHOLD);
        assertTrue(result.isLowConfidence());
    }

    @Test
    void blankOrNullDescriptionIsLowConfidence() {
        assertTrue(categorizer.categorizeWithConfidence("").isLowConfidence());
        assertTrue(categorizer.categorizeWithConfidence(null).isLowConfidence());
    }

    @Test
    void matchesKeywordsOnlyAtTheStartOfAWord() {
        assertEquals(TransactionCategory.RENT_MORTGAGE, categorizer.categorize("RENT PAYMENT APARTMENT LLC"));
        // "rent" inside "current" is not rent.
        assertEquals(TransactionCategory.OTHER, categorizer.categorize("CURRENT BALANCE ADJUSTMENT"));
        assertTrue(AutoCategorizer.startsAWord("seashell shell oil", "shell"));
        assertFalse(AutoCategorizer.startsAWord("seashell", "shell"));
    }

    @Test
    void checksMoreSpecificNamesFirst() {
        assertEquals(TransactionCategory.DINING, categorizer.categorize("UBER EATS PENDING"));
        assertEquals(TransactionCategory.TRANSPORTATION, categorizer.categorize("UBER *TRIP"));
        assertEquals(TransactionCategory.SUBSCRIPTIONS, categorizer.categorize("AMAZON PRIME*2K4LM"));
        assertEquals(TransactionCategory.SHOPPING, categorizer.categorize("AMAZON.COM*AB12CD"));
        assertEquals(TransactionCategory.UTILITIES, categorizer.categorize("T-MOBILE AUTOPAY"));
        assertEquals(TransactionCategory.TRANSFER, categorizer.categorize("CAPITAL ONE AUTOPAY"));
    }

    @Test
    void knowsCommonStudentMerchants() {
        assertEquals(TransactionCategory.GROCERIES, categorizer.categorize("PURCHASE AUTHORIZED ON 03/02 HY-VEE MARSHALL"));
        assertEquals(TransactionCategory.TRANSPORTATION, categorizer.categorize("KWIK TRIP 1234 MARSHALL MN"));
        assertEquals(TransactionCategory.EDUCATION, categorizer.categorize("BOOKSTORE TEXTBOOKS"));
        assertEquals(TransactionCategory.INCOME, categorizer.categorize("IRS TREAS 310 TAX REF"));
    }
}
