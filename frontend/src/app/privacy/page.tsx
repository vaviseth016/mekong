export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl rounded-card border border-border bg-card p-6 sm:p-8 shadow-card space-y-6 khmer-safe">
      <header className="space-y-1 border-b border-border pb-4">
        <h1 className="text-2xl font-bold text-foreground">
          គោលការណ៍ឯកជនភាព (Privacy Policy)
        </h1>
        <p className="text-sm text-muted-foreground">
          Effective Date: 2026-12-29 • Data Minimization & User Control
        </p>
      </header>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">១. ទិន្នន័យដែលយើងប្រមូល (Data We Collect)</h2>
        <p>
          យើងប្រមូលតែព័ត៌មានចាំបាច់សម្រាប់ដំណើរការគណនី និងការផ្សព្វផ្សាយទំនិញ៖ ឈ្មោះបង្ហាញ
          អ៊ីមែល ឬ Telegram ID លេខទូរស័ព្ទ និងទីតាំងខេត្ត/ក្រុង។ រូបភាពទាំងអស់ត្រូវបានលុបទិន្នន័យ
          EXIF និង GPS ដោយស្វ័យប្រវត្តិមុនពេលផ្ទុកឡើង។
        </p>
        <p className="text-sm text-muted-foreground">
          All uploaded images are automatically stripped of EXIF and GPS
          metadata and re-encoded to WebP before public storage.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">២. ការលាក់លេខទាក់ទង (Contact Privacy)</h2>
        <p>
          លេខទូរស័ព្ទ និង Telegram របស់អ្នកត្រូវបានលាក់ពីទំព័រសាធារណៈ ហើយបង្ហាញតែនៅពេលអ្នកទិញចុចប៊ូតុង
          &ldquo;បង្ហាញលេខទាក់ទង&rdquo; ដែលមានការកម្រិតអត្រាចុច (Rate Limiting)។
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">៣. សិទ្ធិលុបគណនី (Account Deletion)</h2>
        <p>
          អ្នកអាចលុបគណនី និងអនាមិកភាពព័ត៌មានផ្ទាល់ខ្លួនរបស់អ្នកបានគ្រប់ពេលតាមទំព័រ Profile →
          &ldquo;លុបគណនីរបស់ខ្ញុំ&rdquo;។
        </p>
        <p className="text-sm text-muted-foreground">
          You may permanently anonymize your PII and close active listings at
          any time from your Profile settings.
        </p>
      </section>
    </article>
  );
}
