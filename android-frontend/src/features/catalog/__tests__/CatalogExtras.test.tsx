import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { catalogApi } from '@/api/catalogApi';
import { SaveServiceButton,CatalogFaqEditor } from '../CatalogExtras';
jest.mock('@/auth/AuthProvider',()=>({useAuth:()=>({status:'signedIn',claims:{userId:'u1'}})}));
jest.mock('expo-router',()=>({useRouter:()=>({push:jest.fn()})}));
jest.mock('@/api/catalogApi',()=>({catalogApi:{isSaved:jest.fn(),saveService:jest.fn(),getFaqs:jest.fn(),saveFaqs:jest.fn()}}));
const api=catalogApi as jest.Mocked<typeof catalogApi>;
function mount(element:ReactElement){const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity},mutations:{gcTime:Infinity}}});return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);}
beforeEach(()=>{jest.clearAllMocks();api.isSaved.mockResolvedValue({result:false} as never);api.getFaqs.mockResolvedValue({result:[{question:'Question',answer:'Answer'}]} as never);});
test('wishlist waits for matching server receipt before changing saved state',async()=>{
 api.saveService.mockResolvedValue({result:true} as never);await mount(<SaveServiceButton id="service"/>);await waitFor(()=>expect(screen.getByRole('button',{name:'Lưu dịch vụ'})).not.toBeDisabled());await fireEvent.press(screen.getByRole('button',{name:'Lưu dịch vụ'}));await waitFor(()=>expect(screen.getByRole('button',{name:'Bỏ lưu'})).toBeTruthy());expect(api.saveService).toHaveBeenCalledWith('service',true);
});
test('FAQ edits persist to the owning service and blank answers cannot be saved',async()=>{
 api.saveFaqs.mockImplementation(async(_id,rows)=>({result:rows}) as never);await mount(<CatalogFaqEditor id="service"/>);await waitFor(()=>expect(screen.getByLabelText('Trả lời')).toHaveDisplayValue('Answer'));await fireEvent.changeText(screen.getByLabelText('Trả lời'),'');expect(screen.getByRole('button',{name:'Lưu'})).toBeDisabled();await fireEvent.changeText(screen.getByLabelText('Trả lời'),'Updated');await fireEvent.press(screen.getByRole('button',{name:'Lưu'}));await waitFor(()=>expect(api.saveFaqs).toHaveBeenCalledWith('service',[{question:'Question',answer:'Updated'}]));
});
