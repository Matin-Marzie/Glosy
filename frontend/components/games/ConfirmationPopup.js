import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    Modal,
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { usePopupStyles } from './WordOfWonders/pop-ups/popupStyles';
import { height } from './WordOfWonders/gameConstants';
import TouchableOpacity from '@/components/TouchableOpacity';
import { createThemedStyles } from '@/utils/themedStyles';

/**
 * Asks before doing something, with CANCEL and YES by default.
 *
 * @param {{ label: string, confirmLabel?: string, onPress: () => void }} [alternative]
 *   Another action, shown instead of CANCEL; an X in the header then closes the
 *   popup. With a confirmLabel it takes two taps: the first shows that label.
 * @param {string} [confirmIcon] - FontAwesome5 icon shown before confirmText
 */
export default function ConfirmationPopup({ visible, onConfirm, onCancel, title = 'Confirm', message = 'Are you sure?', confirmText = 'YES', confirmIcon = null, alternative = null }) {
    const popupStyles = usePopupStyles();
    const styles = useStyles();
    // The alternative was tapped once and waits for the second tap
    const [isAsking, setIsAsking] = useState(false);
    useEffect(() => {
        if (!visible) setIsAsking(false);
    }, [visible]);

    const handleAlternative = () => {
        if (alternative.confirmLabel && !isAsking) setIsAsking(true);
        else alternative.onPress();
    };

    return (
        <Modal
            visible={visible}
            transparent={true}
            animationType="fade"
            onRequestClose={onCancel}
            statusBarTranslucent={true}
        >
            <TouchableOpacity
                style={popupStyles.overlay}
                activeOpacity={1}
                onPress={onCancel}
            >
                <TouchableOpacity
                    activeOpacity={1}
                    onPress={(e) => e.stopPropagation()}
                >
                    <View style={[popupStyles.popup, styles.popup]}>
                        {/* Header */}
                        <View style={popupStyles.popupHeader}>
                            <View style={popupStyles.placeholder} />
                            <Text style={popupStyles.headerText}>{title}</Text>
                            {alternative ? (
                                <TouchableOpacity
                                    style={popupStyles.closeButton}
                                    onPress={onCancel}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel="Close"
                                >
                                    <FontAwesome5 name="times" size={popupStyles.closeButton.size} style={popupStyles.closeButton} />
                                </TouchableOpacity>
                            ) : (
                                <View style={popupStyles.placeholder} />
                            )}
                        </View>

                        {/* Content */}
                        <View style={styles.content}>
                            <Text style={styles.message}>{message}</Text>
                        </View>

                        {/* Action Buttons */}
                        <View style={styles.buttonRow}>
                            <TouchableOpacity
                                style={[styles.button, styles.cancelButton]}
                                onPress={alternative ? handleAlternative : onCancel}
                            >
                                <Text style={[styles.buttonText, styles.cancelText]}>
                                    {alternative ? (isAsking ? alternative.confirmLabel : alternative.label) : 'CANCEL'}
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.button, styles.confirmButton]}
                                onPress={onConfirm}
                            >
                                {confirmIcon && <FontAwesome5 name={confirmIcon} size={14} color="#fff" />}
                                <Text style={[styles.buttonText, styles.confirmText]}>{confirmText}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </TouchableOpacity>
            </TouchableOpacity>
        </Modal>
    );
}

const useStyles = createThemedStyles((t) => ({
    popup: {
        height: height * 0.3
    },
    content: {
        flex: 1,
        paddingVertical: 20,
        paddingHorizontal: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    message: {
        fontSize: 16,
        color: t('#333', DARK_COLORS.text),
        textAlign: 'center',
        lineHeight: 24,
    },
    buttonRow: {
        flexDirection: 'row',
        gap: 10,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderTopWidth: 1,
        borderTopColor: t('#e0e0e0', DARK_COLORS.border),
    },
    button: {
        flex: 1,
        flexDirection: 'row',
        gap: 8,
        paddingVertical: 12,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelButton: {
        backgroundColor: t('#f0f0f0', DARK_COLORS.border),
    },
    confirmButton: {
        backgroundColor: PRIMARY_COLOR,
    },
    buttonText: {
        fontSize: 14,
        fontWeight: '600',
    },
    cancelText: {
        color: t('#333', DARK_COLORS.text),
    },
    confirmText: {
        color: '#fff',
    },
}));
