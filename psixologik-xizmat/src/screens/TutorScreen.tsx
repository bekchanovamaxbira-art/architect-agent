import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, StyleSheet } from 'react-native';
import { getTopic } from '../data/topics';
import { Card, Button, Muted, SectionTitle } from '../components/ui';
import { colors, spacing, radius, font } from '../theme';
import { askTutor } from '../api/gemini';

export default function TutorScreen({ topicId }: { topicId: string }) {
  const topic = getTopic(topicId);

  const [messages, setMessages] = useState<{ role: string; content: string }[]>([
    {
      role: 'assistant',
      content: `Salom! Men sizning AI o'qituvchingizman \u2014 ${topic.title} mavzusi bo'yicha istalgan savol bering, misol bilan tushuntiraman.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const quickQuestions =
    topicId === 'topic2'
      ? [
          'Gilland 6 bosqichli modelni misol bilan tushuntir',
          'Konsultativ aloqaning hissiyligi nima?',
          "Krizisli o'quvchi bilan qanday ishlayman?",
        ]
      : [
          'Korreksiya va kompensatsiyaning farqi nima?',
          "Eng yaqin rivojlanish zonasini misol bilan tushuntir",
          "Shvansaraning 5 bosqichini ko'rsat",
        ];

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    const newMessages = [...messages, { role: 'user', content: input.trim() }];
    setMessages(newMessages);
    setInput('');
    setLoading(true);
    setError(null);
    try {
      const res = await askTutor({
        topic: topic.title,
        context: topic.context,
        messages: newMessages,
      });
      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply }]);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Xatolik yuz berdi');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>{'\ud83e\udd16'} AI O'qituvchi</Text>
          <Muted>Grok bilan suhbat — mavzu kontekstida shaxsiy javoblar</Muted>
        </View>

        {messages.map((m, i) => (
          <View
            key={i}
            style={[styles.bubble, m.role === 'user' ? styles.userBubble : styles.aiBubble]}
          >
            <Text style={styles.bubbleRole}>
              {m.role === 'user' ? '\ud83d\udc64 Siz' : '\ud83e\udd16 AI'}
            </Text>
            <Text style={styles.bubbleText}>{m.content}</Text>
          </View>
        ))}

        {messages.length === 1 && (
          <Card>
            <SectionTitle style={{ fontSize: font.md }}>
              {'\ud83d\udca1'} Boshlash uchun savollar:
            </SectionTitle>
            {quickQuestions.map((q) => (
              <Button
                key={q}
                title={q}
                small
                variant="secondary"
                onPress={() => setInput(q)}
                style={{ marginBottom: 6 }}
              />
            ))}
          </Card>
        )}

        {loading && (
          <View style={[styles.bubble, styles.aiBubble]}>
            <Muted>{'\u23f3'} Grok o'ylayapti...</Muted>
          </View>
        )}

        {error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="Savol bering..."
          placeholderTextColor={colors.textMuted}
          multiline
        />
        <Button
          title={loading ? '...' : '\u27a4'}
          variant="primary"
          onPress={handleSend}
          disabled={loading || !input.trim()}
          style={{ width: 56 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  hero: { marginBottom: spacing.md },
  heroTitle: {
    color: colors.text,
    fontSize: font.hero,
    fontWeight: '800',
  },
  bubble: {
    padding: spacing.md,
    borderRadius: radius.lg,
    marginBottom: 8,
    maxWidth: '95%',
  },
  userBubble: {
    backgroundColor: colors.primaryDark,
    alignSelf: 'flex-end',
  },
  aiBubble: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignSelf: 'flex-start',
  },
  bubbleRole: {
    color: colors.textDim,
    fontSize: font.xs,
    marginBottom: 2,
    fontWeight: '700',
  },
  bubbleText: {
    color: colors.text,
    fontSize: font.md,
    lineHeight: 22,
  },
  inputRow: {
    flexDirection: 'row',
    padding: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.card,
    gap: 6,
  },
  input: {
    flex: 1,
    backgroundColor: colors.bg,
    color: colors.text,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: 120,
    fontSize: font.md,
  },
  error: {
    color: colors.danger,
    fontSize: font.sm,
    marginVertical: 6,
  },
});
