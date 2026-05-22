import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { getTopic } from '../data/topics';
import { Card, Badge, Muted } from '../components/ui';
import { colors, spacing, radius, font } from '../theme';

export default function TheoryScreen({ topicId }: { topicId: string }) {
  const topic = getTopic(topicId);
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: spacing.lg }}>
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>{'\ud83d\udca1'} Nazariya</Text>
        <Muted>{topic.theory.length} ta bo'lim — qisqa va aniq</Muted>
      </View>

      {topic.theory.map((section) => (
        <TouchableOpacity
          key={section.id}
          onPress={() => setExpanded(expanded === section.id ? null : section.id)}
          activeOpacity={0.8}
        >
          <Card style={expanded === section.id ? styles.cardExpanded : undefined}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardIcon}>{section.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{section.title}</Text>
                <Muted>{section.short}</Muted>
              </View>
            </View>

            {expanded === section.id && (
              <View style={styles.cardBody}>
                {section.bullets.map((b, i) => (
                  <Text key={i} style={styles.bullet}>
                    {b}
                  </Text>
                ))}
                <View style={styles.tags}>
                  {section.tags.map((tag) => (
                    <Badge key={tag} label={tag} color={section.color} />
                  ))}
                </View>
              </View>
            )}
          </Card>
        </TouchableOpacity>
      ))}
    </ScrollView>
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
  cardExpanded: {
    borderColor: colors.borderHi,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  cardIcon: { fontSize: 28 },
  cardTitle: {
    color: colors.text,
    fontSize: font.lg,
    fontWeight: '700',
  },
  cardBody: {
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  bullet: {
    color: colors.textDim,
    fontSize: font.md,
    lineHeight: 24,
    marginBottom: 4,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
});
