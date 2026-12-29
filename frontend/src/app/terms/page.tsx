export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl rounded-card border border-border bg-card p-6 sm:p-8 shadow-card space-y-6 khmer-safe">
      <header className="space-y-1 border-b border-border pb-4">
        <h1 className="text-2xl font-bold text-foreground">
          លក្ខខណ្ឌប្រើប្រាស់ (Terms of Service)
        </h1>
        <p className="text-sm text-muted-foreground">
          Effective Date: 2026-12-29 • Mekong (មេគង្គ) C2C Classifieds Platform
        </p>
      </header>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">១. តួនាទីជាវេទិកាផ្សព្វផ្សាយអន្តរការី (Intermediary Disclaimer)</h2>
        <p>
          មេគង្គ (Mekong) គឺជាវេទិកាផ្សព្វផ្សាយទំនិញអនឡាញរវាងអ្នកប្រើប្រាស់ និងអ្នកប្រើប្រាស់ (C2C)
          ដោយអនុលោមតាមគោលការណ៍ច្បាប់ពាណិជ្ជកម្មអេឡិចត្រូនិកកម្ពុជា។
          យើងមិនកាន់កាប់ ត្រួតពិនិត្យគុណភាព ឬធានាលើទំនិញ និងប្រតិបត្តិការទូទាត់ក្រៅវេទិកាឡើយ។
        </p>
        <p className="text-sm text-muted-foreground">
          Mekong operates solely as a C2C intermediary classifieds venue. We do
          not own, inspect, hold custody of, or guarantee any listed items or
          off-platform payments between buyers and sellers.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">២. ទំនិញ និងខ្លឹមសារហាមឃាត់ (Prohibited Items)</h2>
        <ul className="list-disc pl-6 space-y-1 text-[15px]">
          <li>ល្បែងស៊ីសងអនឡាញ កាស៊ីណូ និងការផ្សាយពាណិជ្ជកម្មបោកប្រាស់</li>
          <li>អាវុធ គ្រឿងញៀន ឯកសារអត្តសញ្ញាណក្លែងក្លាយ និងគណនីធនាគារក្លែងក្លាយ</li>
          <li>សត្វព្រៃហាមឃាត់ និងខ្លឹមសារអាសអាភាស</li>
        </ul>
        <p className="text-sm text-muted-foreground">
          Online gambling spam, weapons, illegal drugs, fake IDs or bank
          accounts, endangered wildlife, and adult content are strictly banned.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">៣. ការអនុវត្តវិធានការសុវត្ថិភាព (Enforcement)</h2>
        <p>
          យើងរក្សាសិទ្ធិក្នុងការលាក់ ឬលុបទំនិញដែលបំពានគោលការណ៍ និងផ្អាកគណនីដោយមិនចាំបាច់ជូនដំណឹងជាមុន។
        </p>
      </section>
    </article>
  );
}
