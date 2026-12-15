import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {fireEvent,render,screen,waitFor,act} from '@testing-library/react-native';
import {getDocumentAsync} from 'expo-document-picker';
import {http} from '@/api/client';
import {PrivateAttachments} from '../PrivateAttachments';
let mockUser='owner';
jest.mock('@/auth/AuthProvider',()=>({useAuth:()=>({token:'jwt',claims:{userId:mockUser}})}));
jest.mock('@/api/client',()=>({http:{get:jest.fn(),post:jest.fn()}}));
jest.mock('expo-document-picker',()=>({getDocumentAsync:jest.fn()}));
jest.mock('@/lib/signedFile',()=>({saveSignedFile:jest.fn()}));
const id='00000000-0000-0000-0000-000000000001';
function tree(){return <QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity},mutations:{retry:false,gcTime:Infinity}}})}><PrivateAttachments kind="report" id={id}/></QueryClientProvider>;}
beforeEach(()=>{jest.clearAllMocks();mockUser='owner';(http.get as jest.Mock).mockResolvedValue({result:[]});});
test('a file picker completing after account switch cannot upload into the next account',async()=>{
 let finish!:(value:unknown)=>void;(getDocumentAsync as jest.Mock).mockReturnValue(new Promise(resolve=>{finish=resolve;}));const view=await render(tree());await waitFor(()=>expect(screen.getByRole('button',{name:'Chọn tệp riêng tư'})).not.toBeDisabled());await fireEvent.press(screen.getByRole('button',{name:'Chọn tệp riêng tư'}));mockUser='next';await view.rerender(tree());await act(async()=>finish({canceled:false,assets:[{uri:'file:///private.pdf',name:'private.pdf',mimeType:'application/pdf',size:10}]}));expect(http.post).not.toHaveBeenCalled();
});
test('list receipts for another case are rejected before displaying files',async()=>{
 (http.get as jest.Mock).mockResolvedValue({result:[{id:'file',reportId:'another-case',originalName:'private.pdf'}]});await render(tree());await waitFor(()=>expect(screen.getByText('Không xử lý được tệp. Kiểm tra quyền, loại tệp và dung lượng rồi thử lại.')).toBeTruthy());expect(screen.queryByText('private.pdf')).toBeNull();
});
