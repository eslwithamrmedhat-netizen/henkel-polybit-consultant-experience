import XCTest
@testable import AmrDailyCore

final class ParserTests: XCTestCase {
    let ctx = TimeContext.dubai
    var parser: BilingualParser { BilingualParser(context: ctx, now: ctx.date(2026, 12, 16, 9, 12)) }

    func testF01SampleSplitsIntoFourClauses() {
        let text = "انقل التمرين للساعة تمانية بالليل، وفكرني أبعت الـ test reports بكرة الساعة عشرة الصبح. Parking was 12 dirhams. فكرة نعمل فيديو قصير للحاسبة."
        let clauses = parser.parse(text)
        XCTAssertEqual(clauses.count, 4)
        XCTAssertEqual(clauses[0].kind, .moveTraining)
        XCTAssertEqual(clauses[0].time, .exact(LocalTime(hour: 20)))
        XCTAssertEqual(clauses[1].kind, .reminder)
        XCTAssertEqual(clauses[1].time, .exact(LocalTime(hour: 10)))
        XCTAssertEqual(clauses[1].date, LocalDate(year: 2026, month: 12, day: 17))
        XCTAssertEqual(clauses[1].subject, "Send test reports")
        XCTAssertEqual(clauses[2].kind, .expense)
        XCTAssertEqual(clauses[2].amounts.first?.money, Money(major: 12))
        XCTAssertEqual(clauses[2].amounts.first?.category, "Transport")
        XCTAssertEqual(clauses[3].kind, .idea)
    }

    func testAcceptance2ArabicIndicDigitsAndAfternoon() {
        let clauses = parser.parse("فكرة لسيريسيت نعمل QR يفتح الحاسبة على طول. وفكرني بكرة الساعة ٣ العصر أكلم الاستشاري")
        XCTAssertEqual(clauses.count, 2)
        XCTAssertEqual(clauses[0].kind, .idea)
        XCTAssertEqual(clauses[1].kind, .reminder)
        XCTAssertEqual(clauses[1].date, LocalDate(year: 2026, month: 12, day: 17))
        XCTAssertEqual(clauses[1].time, .exact(LocalTime(hour: 15)))
        XCTAssertEqual(clauses[1].subject, "Call the consultant")
    }

    func testBareEightIsAmbiguous() {
        let c = parser.parseClause("انقل التمرين لتمانية")
        XCTAssertEqual(c.time, .ambiguous([LocalTime(hour: 8), LocalTime(hour: 20)]))
    }

    func testEnglishTimes() {
        XCTAssertEqual(parser.parseClause("remind me tomorrow at ten in the morning to call").time, .exact(LocalTime(hour: 10)))
        XCTAssertEqual(parser.parseClause("move gym to 8pm").time, .exact(LocalTime(hour: 20)))
        XCTAssertEqual(parser.parseClause("meeting at 18:30").time, .exact(LocalTime(hour: 18, minute: 30)))
        XCTAssertEqual(parser.parseClause("call at 08:00").time, .exact(LocalTime(hour: 8)))
        XCTAssertTrue(parser.parseClause("call at 8").time?.isAmbiguous ?? false)
        XCTAssertTrue(parser.parseClause("call at 8:30").time?.isAmbiguous ?? false)
    }

    func testTwoExpensesInOneClause() {
        let c = parser.parseClause("Lunch 38 AED and parking 12 AED")
        XCTAssertEqual(c.kind, .expense)
        XCTAssertEqual(c.amounts.count, 2)
        XCTAssertEqual(c.amounts.map(\.money.minorUnits), [3800, 1200])
        XCTAssertEqual(c.amounts.map(\.category), ["Food", "Transport"])
        XCTAssertEqual(c.amounts.map(\.label), ["Lunch", "Parking"])
    }

    func testArabicDigitsInAmountAndDecimal() {
        let c = parser.parseClause("قهوة ١٥٫٥ درهم")
        XCTAssertEqual(c.amounts.first?.money.minorUnits, 1550)
    }

    func testForeignCurrencyKept() {
        let c = parser.parseClause("Taxi 20 USD")
        XCTAssertEqual(c.amounts.first?.money.currency, "USD")
    }

    func testNightRule() {
        XCTAssertEqual(parser.parseClause("فكرني الساعة اتنين بالليل").time, .exact(LocalTime(hour: 2)))
        XCTAssertEqual(parser.parseClause("فكرني الساعة تسعة بالليل").time, .exact(LocalTime(hour: 21)))
        XCTAssertEqual(parser.parseClause("فكرني الساعة تمانية ونص الصبح").time, .exact(LocalTime(hour: 8, minute: 30)))
    }

    func testNoDeadlineInvented() {
        let c = parser.parseClause("Idea: pitch concept for a smart-city waterproofing demo")
        XCTAssertEqual(c.kind, .idea)
        XCTAssertNil(c.time)
        XCTAssertNil(c.date)
    }

    func testNormalizerFoldsArabic() {
        XCTAssertEqual(TextNormalizer.normalize("فِكْرَة ٣"), "فكره 3")
        XCTAssertEqual(TextNormalizer.normalize("أحمد"), TextNormalizer.normalize("احمد"))
    }
}
