import React from 'react';
import { View, Text, Modal } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Animated } from 'react-native';
import { usePopupStyles } from '../../WordOfWonders/pop-ups/popupStyles';
import VocabularyListItem from '../../../vocabulary/VocabularyListItem';
import TouchableOpacity from '@/components/TouchableOpacity';
import { DARK_COLORS } from '@/constants/App';
import { createThemedStyles } from '@/utils/themedStyles';

export default function WordleCellPopup({ visible, onClose, words }) {
    const popupStyles = usePopupStyles();
    const styles = useStyles();
    const list = Array.isArray(words) ? words : [];

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onClose}
            statusBarTranslucent
        >
            <GestureHandlerRootView style={{ flex: 1 }}>
                <TouchableOpacity
                    style={popupStyles.overlay}
                    activeOpacity={1}
                    onPress={onClose}
                    game="wordle"
                >
                    <TouchableOpacity
                        activeOpacity={1}
                        onPress={(e) => e.stopPropagation()}
                    >
                        <View style={popupStyles.popup}>
                            {/* Header */}
                            <View style={popupStyles.popupHeader}>
                                <View style={popupStyles.placeholder} />
                                <Text style={popupStyles.headerText}>MEANING</Text>
                                <TouchableOpacity
                                    style={popupStyles.closeButton}
                                    onPress={onClose}
                                    game="wordle"
                                >
                                    <FontAwesome5
                                        name="times"
                                        size={popupStyles.closeButton.size}
                                        style={popupStyles.closeButton}
                                    />
                                </TouchableOpacity>
                            </View>

                            {/* Content */}
                            <View style={popupStyles.content}>
                                <Animated.FlatList
                                    style={{ flex: 1 }}
                                    data={list}
                                    keyExtractor={(item, index) => `word-${item?.id ?? 'noid'}-${index}`}
                                    renderItem={({ item }) => (
                                        <VocabularyListItem item={item} />
                                    )}
                                    ListEmptyComponent={<Text style={styles.emptyText}>No word selected.</Text>}
                                    scrollEnabled={true}
                                    nestedScrollEnabled={true}
                                    keyboardShouldPersistTaps="handled"
                                />
                            </View>
                        </View>
                    </TouchableOpacity>
                </TouchableOpacity>
            </GestureHandlerRootView>
        </Modal>
    );
}

const useStyles = createThemedStyles((t) => ({
    emptyText: {
        color: t('#888', DARK_COLORS.textSecondary),
        textAlign: 'center',
        paddingVertical: 10,
    },
}));
