import React from 'react';
import {
    View,
    Text,
    Modal,
    Animated,
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { usePopupStyles } from './popupStyles';
import VocabularyListItem from '../../../vocabulary/VocabularyListItem';
import TouchableOpacity from '@/components/TouchableOpacity';
import { DARK_COLORS } from '@/constants/App';
import { createThemedStyles } from '@/utils/themedStyles';

export default function SeeMeaningPopUp({ visible, onClose, foundWords = [] }) {
    const popupStyles = usePopupStyles();
    const styles = useStyles();
    return (
        <Modal
            visible={visible}
            transparent={true}
            animationType="fade"
            onRequestClose={onClose}
            statusBarTranslucent={true}
        >
            <GestureHandlerRootView style={{ flex: 1 }}>
                <TouchableOpacity
                    style={popupStyles.overlay}
                    activeOpacity={1}
                    onPress={onClose}
                    game="wordOfWonders"
                >
                    <TouchableOpacity
                        activeOpacity={1}
                        onPress={(e) => e.stopPropagation()}
                    >
                        <View style={popupStyles.popup}>
                            {/* Header */}
                            <View style={popupStyles.popupHeader}>
                                <View style={popupStyles.placeholder} />
                                <Text style={popupStyles.headerText}>MEANINGS</Text>
                                <TouchableOpacity
                                    style={popupStyles.closeButton}
                                    onPress={onClose}
                                    game="wordOfWonders"
                                >
                                    <FontAwesome5 name="times" size={popupStyles.closeButton.size} style={popupStyles.closeButton} />
                                </TouchableOpacity>
                            </View>

                            {/* Content */}
                            <View style={popupStyles.content}>
                                <Animated.FlatList
                                    style={{flex: 1}}
                                    data={foundWords}
                                    keyExtractor={(item, index) => String(item?.id ?? item?.written_form ?? index)}
                                    renderItem={({ item }) => (
                                        <VocabularyListItem
                                            item={item}
                                        />
                                    )}
                                    ListEmptyComponent={<Text style={styles.emptyText}>No words found.</Text>}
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
