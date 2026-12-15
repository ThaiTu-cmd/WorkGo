import { fireEvent,render,screen,waitFor } from '@testing-library/react-native';
import { authApi } from '@/api/authApi';
import { EmailChallengeScreen } from '../EmailChallengeScreen';
const mockSignOut=jest.fn();
jest.mock('@/auth/AuthProvider',()=>({useAuth:()=>({status:'signedIn',signOut:mockSignOut})}));
jest.mock('expo-router',()=>({useRouter:()=>({replace:jest.fn()})}));
jest.mock('@/api/authApi',()=>({authApi:{requestEmailChallenge:jest.fn(),confirmEmailChallenge:jest.fn()}}));
beforeEach(()=>{jest.clearAllMocks();(authApi.requestEmailChallenge as jest.Mock).mockResolvedValue({result:{challengeId:'flow',resendAfterSeconds:60}});(authApi.confirmEmailChallenge as jest.Mock).mockResolvedValue({code:1000});});
test('recovery submits code and new password then drops the revoked session',async()=>{
 await render(<EmailChallengeScreen/>);await fireEvent.changeText(screen.getByLabelText('Email đăng ký'),'alice@example.test');await fireEvent.press(screen.getByRole('button',{name:'Gửi mã'}));await waitFor(()=>expect(screen.getByLabelText('Mã 6 chữ số')).toBeTruthy());await fireEvent.changeText(screen.getByLabelText('Mã 6 chữ số'),'123456');await fireEvent.changeText(screen.getByLabelText('Mật khẩu mới (ít nhất 8 ký tự)'),'password8');await fireEvent.press(screen.getByRole('button',{name:'Xác nhận'}));await waitFor(()=>expect(mockSignOut).toHaveBeenCalled());expect(authApi.confirmEmailChallenge).toHaveBeenCalledWith('flow','123456','password8',false);expect(screen.getByText('Đã cập nhật thành công.')).toBeTruthy();
});
test('email verification uses current account flow and keeps its session',async()=>{
 await render(<EmailChallengeScreen verifyEmail/>);await fireEvent.press(screen.getByRole('button',{name:'Gửi mã'}));await waitFor(()=>expect(authApi.requestEmailChallenge).toHaveBeenCalledWith('',true));await fireEvent.changeText(screen.getByLabelText('Mã 6 chữ số'),'123456');await fireEvent.press(screen.getByRole('button',{name:'Xác nhận'}));await waitFor(()=>expect(authApi.confirmEmailChallenge).toHaveBeenCalledWith('flow','123456','',true));expect(mockSignOut).not.toHaveBeenCalled();
});
