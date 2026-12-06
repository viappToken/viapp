export declare const STELLAR_NETWORKS: {
    readonly testnet: {
        readonly passphrase: "Test SDF Network ; September 2015";
        readonly rpcUrl: "https://soroban-testnet.stellar.org";
        readonly horizonUrl: "https://horizon-testnet.stellar.org";
        readonly explorerBase: "https://stellar.expert/explorer/testnet";
    };
    readonly mainnet: {
        readonly passphrase: "Public Global Stellar Network ; September 2015";
        readonly rpcUrl: "https://mainnet.sorobanrpc.com";
        readonly horizonUrl: "https://horizon.stellar.org";
        readonly explorerBase: "https://stellar.expert/explorer/public";
    };
};
export declare const DEPLOYMENTS: {
    readonly testnet: {
        readonly giftVault: "CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4";
        readonly landRegistry: "CBHV425VRJWABCVHM4WDGKGGXNCBGYUAXEUHIOJVA4SEUFO4HSWK57MC";
        readonly usdcSac: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
        readonly xlmSac: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
    };
    readonly mainnet: {
        readonly giftVault: "";
        readonly landRegistry: "";
        readonly usdcSac: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75";
        readonly usdcIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
    };
};
