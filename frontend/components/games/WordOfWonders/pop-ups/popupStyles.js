import { Dimensions } from 'react-native';
import { DARK_COLORS } from '@/constants/App';
import { createThemedStyles } from '@/utils/themedStyles';
import { GREEN, height } from '../gameConstants';

const SCREEN_WIDTH = Dimensions.get('window').width;

export const usePopupStyles = createThemedStyles((t) => ({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    popup: {
        backgroundColor: t('#fff', DARK_COLORS.surface),
        borderRadius: 15,
        width: SCREEN_WIDTH * 0.85,
        height: height * 0.6,
        overflow: 'hidden',
    },
    popupHeader: {
        backgroundColor: GREEN,
        paddingVertical: 15,
        paddingHorizontal: 20,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    placeholder: {
        width: 30,
    },
    headerText: {
        color: t('#000', DARK_COLORS.text),
        fontSize: 18,
        fontWeight: 'bold',
        flex: 1,
        textAlign: 'center',
    },
    closeButton: {
        color: t('#000', DARK_COLORS.text),
        size: 24,
        width: 30,
        height: 30,
        justifyContent: 'center',
        alignItems: 'center',
    },
    content: {
        flex: 1,
        paddingVertical: 15,
        paddingHorizontal: 2,
        height: '100%',
    },
}));
