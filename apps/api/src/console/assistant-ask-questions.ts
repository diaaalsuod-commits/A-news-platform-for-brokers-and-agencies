/** C7 of docs/plans/ai-assistant.md: invented questions about the demo data. */
export const ASK_QUESTIONS: readonly { shows: string; message: string; follows?: true }[] = [
  { shows: 'found', message: 'في شقق بكفرسوسة لحد 20 مليون؟' },
  { shows: 'refined', message: 'وبتلات غرف وما فوق؟', follows: true },
  { shows: 'alternatives', message: 'بدي شقة بالمالكي بأقل من 8 مليون' },
  { shows: 'ambiguous place', message: 'شو في شقق بالمزعة لحد 30 مليون؟' },
  { shows: 'governorate', message: 'شو أرخص فيلا بريف دمشق؟' },
  { shows: 'spelling «المزه»', message: 'بدي شقة بالمزه غرفتين وصالون' },
  { shows: 'project', message: 'إيمتى تسليم مشروع أبراج الزيتون؟' },
  { shows: 'out of scope', message: 'مين ربح مباراة مبارح؟' },
  {
    shows: 'phone number in the question',
    message: 'زبوني رقمه 0970 000 031 وبدو فيلا بدمر لحد 60 مليون',
  },
  { shows: 'district with no neighbour', message: 'في شقة بيعفور تحت المليونين؟' },
];
