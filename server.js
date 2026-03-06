import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import fetch from 'node-fetch';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors());
app.use(bodyParser.json());

const PORT = process.env.PORT || 5000;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

const userData = {};
const getToday = () => new Date().toISOString().split('T')[0];

app.post('/api/analyze', async (req, res) => {
  console.log('İstek geldi:', req.body);
  try {
    const { userId, text, language = 'en', mode = 'free', options = [] } = req.body;

    if (!userId || !text) return res.status(400).json({ error: 'userId & text required' });

    if (!userData[userId]) userData[userId] = { date: getToday(), freeCount: 0, cache: {} };

    if (userData[userId].date !== getToday()) {
      userData[userId].date = getToday();
      userData[userId].freeCount = 0;
    }

    if (mode === 'free' && userData[userId].freeCount >= 1)
      return res.status(403).json({ error: 'Daily free limit reached' });

    if (userData[userId].cache[text])
      return res.json({ result: userData[userId].cache[text] + ' (from cache)' });

    const langInstruction = language === 'tr'
      ? 'IMPORTANT: You MUST respond entirely in Turkish (Türkçe). Do not use any English.'
      : 'IMPORTANT: You MUST respond entirely in English.';

    let prompt = '';
    if (mode === 'free') {
      prompt = `
${langInstruction}
You are a rational decision-structuring assistant.
Do NOT provide therapy, medical, or legal advice.
User input:
"${text}"
Format your response with these exact sections:
1. Durum Özeti (Situation Summary)
2. Duygusal Katman (Emotional Layer)
3. Mantıksal Faktörler (Logical Factors)
4. Risk ve Kazanım (Risk vs Reward Overview)
5. Sonraki Adım (One Clear Next Action Step)
Keep response under 220 words.
Be structured, calm, and practical.
`;
    } else {
      prompt = `
${langInstruction}
You are an advanced structured decision analyst.
User options:
${options.join('\n')}
For each option provide:
- Artılar (Pros)
- Eksiler (Cons)
- Uzun vadeli etki (Long-term impact)
- Risk seviyesi (1-10)
- Stratejik netlik skoru (1-10)
Then provide:
- Karşılaştırma özeti (Comparison summary)
- En rasyonel seçenek (Most rational option - without being absolute)
Keep structured formatting.
Max 350 words.
`;
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gpt-3.5-turbo',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.7,
        max_tokens: 800
      })
    });

    const data = await response.json();
    console.log('OpenAI response:', JSON.stringify(data));
    const aiText = data.choices?.[0]?.message?.content || 'No response';

    if (mode === 'free') userData[userId].freeCount += 1;
    userData[userId].cache[text] = aiText;

    res.json({ result: aiText });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
