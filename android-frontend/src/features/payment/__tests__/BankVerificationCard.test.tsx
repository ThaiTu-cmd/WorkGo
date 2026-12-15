import { fireEvent,render,screen,waitFor } from '@testing-library/react-native';
import {paymentApi} from '@/api/paymentApi';
import {BankVerificationCard} from '../BankVerificationCard';
jest.mock('expo-crypto',()=>({randomUUID:()=> '00000000-0000-0000-0000-000000000001'}));
jest.mock('@/api/paymentApi',()=>({paymentApi:{verifyBeneficiary:jest.fn()}}));
test('mismatched proof is rejected and retry keeps the same verification ID',async()=>{
 const done=jest.fn();(paymentApi.verifyBeneficiary as jest.Mock).mockResolvedValueOnce({result:{id:'wrong'}}).mockImplementationOnce(async body=>({result:{...body,id:body.verifiedBeneficiaryId}}));await render(<BankVerificationCard onVerified={done}/>);
 await fireEvent.changeText(screen.getByLabelText('Mã ngân hàng cần xác minh'),'VCB');await fireEvent.changeText(screen.getByLabelText('Số tài khoản cần xác minh'),'123456789');await fireEvent.changeText(screen.getByLabelText('Tên chủ tài khoản cần xác minh'),'tran huu trung');
 await fireEvent.press(screen.getByRole('button',{name:'Xác minh tài khoản'}));await waitFor(()=>expect(paymentApi.verifyBeneficiary).toHaveBeenCalledTimes(1));expect(done).not.toHaveBeenCalled();await waitFor(()=>expect(screen.getByRole('button',{name:'Xác minh tài khoản'})).not.toBeDisabled());await fireEvent.press(screen.getByRole('button',{name:'Xác minh tài khoản'}));await waitFor(()=>expect(done).toHaveBeenCalled());expect((paymentApi.verifyBeneficiary as jest.Mock).mock.calls[0][0]).toEqual((paymentApi.verifyBeneficiary as jest.Mock).mock.calls[1][0]);
});
