package com.kyf.knowyourfinance.service;

import com.kyf.knowyourfinance.model.TransactionCategory;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Measures the categorizer on two labeled sets of made-up bank lines.
 * categorizer-eval.csv was written first and used to choose the keywords;
 * categorizer-holdout.csv was written afterwards and never used to tune
 * them, so it shows how the categorizer does on merchants it has not seen.
 * Accuracy counts every right answer; precision counts how often a real
 * category (anything but Other) was right, which is what matters most:
 * a missed merchant falls back to Other and is flagged, while a wrong
 * category would quietly mislead the user. Results are in docs/ai-feature.md.
 */
class AutoCategorizerEvaluationTest {

    private final AutoCategorizer categorizer = new AutoCategorizer();

    record Score(int total, int correct, int guessed, int guessedRight) {
        double accuracy() { return (double) correct / total; }
        double precision() { return guessed == 0 ? 1.0 : (double) guessedRight / guessed; }
    }

    private Score score(String resource) throws IOException {
        int total = 0, correct = 0, guessed = 0, guessedRight = 0;
        try (InputStream in = getClass().getResourceAsStream("/" + resource)) {
            List<String> lines = new String(in.readAllBytes(), StandardCharsets.UTF_8).lines().skip(1).toList();
            for (String line : lines) {
                int comma = line.lastIndexOf(',');
                String description = line.substring(0, comma);
                TransactionCategory expected = TransactionCategory.valueOf(line.substring(comma + 1).trim());
                TransactionCategory actual = categorizer.categorize(description);
                total++;
                if (actual == expected) correct++;
                if (actual != TransactionCategory.OTHER) {
                    guessed++;
                    if (actual == expected) guessedRight++;
                }
            }
        }
        Score result = new Score(total, correct, guessed, guessedRight);
        System.out.printf("AI-EVAL %s: accuracy %d/%d (%.1f%%), precision %d/%d (%.1f%%)%n", resource,
                correct, total, 100 * result.accuracy(), guessedRight, guessed, 100 * result.precision());
        return result;
    }

    @Test
    void knownMerchantsAreCategorizedCorrectly() throws IOException {
        Score tuning = score("categorizer-eval.csv");
        assertTrue(tuning.accuracy() >= 0.95, "tuning set accuracy fell to " + tuning.accuracy());
    }

    @Test
    void unseenMerchantsFallBackToOtherInsteadOfAWrongCategory() throws IOException {
        Score holdout = score("categorizer-holdout.csv");
        // A floor, so a change that makes things worse is caught.
        assertTrue(holdout.accuracy() >= 0.35, "holdout accuracy fell to " + holdout.accuracy());
        assertTrue(holdout.precision() >= 0.95, "holdout precision fell to " + holdout.precision());
    }
}
