import { Image, Text, type StyleProp, type TextStyle } from 'react-native';
import type { Letter } from '@/hooks/useLetters';

type Props = {
  letter: Letter;
  /** Font size the letter is drawn at; an image is sized relative to it. */
  fontSize: number;
  color: string;
  style?: StyleProp<TextStyle>;
  /** Shrink long signs to fit on one line. */
  fit?: boolean;
};

/**
 * A letter as text, or as its image_url when it has one - for marks that
 * fonts draw too small to see (Tashdid on Android). The image is a single
 * colour shape, tinted to match the text.
 */
export default function LetterGlyph({ letter, fontSize, color, style, fit }: Props) {
  if (letter.image_url) {
    const width = fontSize * 0.6;
    return (
      <Image
        source={{ uri: letter.image_url }}
        accessibilityLabel={letter.metadata?.roman_name ?? letter.letter_sign}
        style={{ width, height: width * 0.82, marginVertical: fontSize * 0.25, tintColor: color }}
        resizeMode="contain"
      />
    );
  }

  return (
    <Text style={[style, { color }]} {...(fit ? { numberOfLines: 1, adjustsFontSizeToFit: true } : null)}>
      {letter.letter_sign}
    </Text>
  );
}
